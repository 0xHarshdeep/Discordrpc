# Discord RPC Engine — per-user custom cards

Each Discord user controls **their own** Rich Presence card. A bot on a host
mints a private key per user; a small client on the user's own machine reads
that card and writes it to that user's own Discord pipe.

> Why it works this way: Discord only lets a *local* client set its *own*
> account's presence. No bot or token can set another user's card. So the
> store lives on the server, the write happens on each user's machine.

## Pieces

| Piece | Runs on | Role |
|---|---|---|
| `index.js` | host (Wispbyte) | bot + web API + `/rpc` key issuer |
| `store.js` | host | per-user card + key store (Mongo, JSON fallback) |
| `api.js` | host | auth-gated, self-scoped card endpoints |
| `public/index.html` | host | web editor for a user's own card |
| `client.js` | **user's own PC** | reads their card, writes their RPC |

## Server side (the host)

1. Copy env and fill it:
   ```bash
   cp .env.example .env
   ```
   Set `DISCORD_TOKEN`, `APP_ID`, `GUILD_ID`. `MONGO_URL` optional.
2. Install and run:
   ```bash
   npm install
   npm start
   ```
   Expect `[api] up on :3000`, `[boot] logged in as ...`.
3. Invite the bot (OAuth2 scopes `bot` + `applications.commands`), then in
   your server type `/rpc` → your private `rop_...` key arrives by DM.

## Client side (every user, on their own machine)

```bash
npm install discord-rpc
APP_ID=<app id> RPC_KEY=rop_xxxx API_BASE=https://<host>/api/card node client.js
```

Discord Desktop must be running. The card updates within 15s of any change.

## Isolation

`/rpc` mints exactly one key per Discord user id. The API resolves a key to a
single id and every read/write is scoped to it — no endpoint accepts a target
id, so one user's key can never touch another's card.
