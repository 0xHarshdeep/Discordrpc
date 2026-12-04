#!/usr/bin/env node
// lang: JS (Node 18+), file: client.js, target: the USER'S OWN machine with Discord Desktop running
// *discord-rpc writes to THIS machine's discord-ipc-N — it can never reach another user's pipe*
//
// Usage (no repo clone needed):
//   npx discord-rpc-client --app <APP_ID> --key <rop_xxx> --api <API_BASE>
// or via env: APP_ID / RPC_KEY / API_BASE
'use strict';
const RPC = require('discord-rpc');

// ---------- tiny arg parser (--flag value) ----------
function arg(name) {
  const idx = process.argv.indexOf('--' + name);
  return idx !== -1 ? process.argv[idx + 1] : undefined;
}

const CLIENT_ID = arg('app') || process.env.APP_ID;
const API_KEY = arg('key') || process.env.RPC_KEY;
const API_BASE = arg('api') || process.env.API_BASE || 'http://78.154.103.48:12173/api/card';

if (!CLIENT_ID || !API_KEY) {
  console.error(
    'usage: npx discord-rpc-client --app <APP_ID> --key <rop_xxx> [--api <url>]\n' +
      'get your key from /rpc → Link Token in Discord.'
  );
  process.exit(1);
}

const rpc = new RPC.Client({ transport: 'ipc' });

async function pullCard() {
  const r = await fetch(API_BASE, { headers: { 'x-api-key': API_KEY } });
  if (!r.ok) throw new Error('card fetch failed: ' + r.status);
  return r.json(); // { title, state, description, photo, buttons, type, party, status }
}

// type codes: 0 Playing 1 Streaming 2 Listening 3 Watching 4 Custom 5 Competing
async function apply(card) {
  const activity = {
    details: card.title || 'Custom RPC',
    state: card.description || card.state || ' ',
    largeImageKey: card.photo || 'gta6',
    largeImageText: card.title || 'RPC',
    instance: false,
  };
  if (typeof card.type === 'number') activity.type = card.type;
  if (card.startedAt) activity.startTimestamp = card.startedAt;
  if (card.party) {
    const [cur, max] = String(card.party).split('/').map((n) => parseInt(n, 10) || 0);
    activity.partySize = cur || 1;
    activity.partyMax = max || 4;
  }
  if (Array.isArray(card.buttons) && card.buttons.length) {
    activity.buttons = card.buttons.slice(0, 2); // client truncates past 2
  }
  await rpc.setActivity(activity);
  console.log('[rpc] applied:', activity.details);
}

rpc.on('ready', async () => {
  console.log('[rpc] connected as', rpc.user.username, '→ streaming from', API_BASE);
  try {
    await apply(await pullCard());
  } catch (e) {
    console.warn('[rpc] initial pull:', e.message);
  }
  setInterval(async () => {
    try {
      await apply(await pullCard());
    } catch (e) {
      console.warn('[rpc] refresh:', e.message);
    }
  }, 15_000); // 15s keepalive + live re-pull from the panel
});

rpc.login({ clientId: CLIENT_ID }).catch((e) => {
  console.error('[rpc] login failed — is Discord Desktop running?', e.message);
  process.exit(1);
});
