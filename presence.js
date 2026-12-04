// lang: JS (Node 18+), file: presence.js
// Opens ONE gateway websocket per stored USER TOKEN, IDENTIFYs AS THAT USER,
// then pushes presence (op:3). This is the user-token RPC path — it renders on
// web AND desktop because it drives the user's own gateway session, so there is
// no local IPC pipe and no desktop requirement.
//
// *A user token is full-account power and automating a user account is a ToS
// ban vector. Tokens arrive only from the member's own /rpc link, live encrypted
// in vault.js, and are never logged.*
'use strict';
const WebSocket = require('ws');
const vault = require('./vault');

const GATEWAY = 'wss://gateway.discord.gg/?v=10&encoding=json';
const SHARED_APP_ID = process.env.SHARED_APP_ID; // app whose uploaded asset keys cards reference

const sessions = new Map(); // userId -> { ws, token, card, heartbeat, attempts }
let onInvalid = null; // set via setInvalidHook; called with userId when a token dies

// register a handler for dead tokens (used to DM the member a re-link nudge)
function setInvalidHook(fn) {
  onInvalid = typeof fn === 'function' ? fn : null;
}

// Build the Discord activity object from a stored card.
// type codes: 0 Playing 1 Streaming 2 Listening 3 Watching 4 Custom 5 Competing
function activity(card) {
  const a = {
    name: String(card.title || 'Custom RPC').slice(0, 128),
    type: typeof card.type === 'number' ? card.type : 0,
  };
  if (SHARED_APP_ID) a.application_id = SHARED_APP_ID;
  if (card.state) a.details = String(card.state).slice(0, 128);
  if (card.description) a.state = String(card.description).slice(0, 128);
  if (card.startedAt) a.timestamps = { start: Number(card.startedAt) };
  if (card.photo) {
    // bare key (e.g. "gta6") resolves against SHARED_APP_ID assets;
    // an https url resolves via Discord's external-image proxy.
    a.assets = {
      large_image: String(card.photo).slice(0, 256),
      large_text: String(card.title || 'RPC').slice(0, 128),
    };
  }
  if (Array.isArray(card.buttons) && card.buttons.length) {
    a.buttons = card.buttons
      .slice(0, 2)
      .map((b) => String(b?.label ?? b).slice(0, 32));
  }
  return a;
}

const presenceFrame = (card, status = 'online') => ({
  op: 3,
  d: { since: 0, activities: card ? [activity(card)] : [], status, afk: false },
});

// start a presence session for one user; self-heals across gateway drops
function start(userId, token, card) {
  stop(userId); // never stack sockets for one user

  const ws = new WebSocket(GATEWAY);
  const rec = { ws, token, card, heartbeat: null, attempts: 0, closed: false };
  sessions.set(userId, rec);

  const clearBeat = () => {
    if (rec.heartbeat) clearInterval(rec.heartbeat);
    rec.heartbeat = null;
  };

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw);
    } catch {
      return;
    }

    // HELLO -> identify as the user, carrying presence inline
    if (msg.op === 10) {
      const interval = msg.d?.heartbeat_interval ?? 41250;
      ws.send(
        JSON.stringify({
          op: 2,
          d: {
            token,
            intents: 0,
            properties: { $os: 'linux', $browser: 'wispbyte-rpc', $device: 'wispbyte-rpc' },
            presence: { status: 'online', since: 0, activities: card ? [activity(card)] : [], afk: false },
            compress: false,
          },
        })
      );
      clearBeat();
      rec.heartbeat = setInterval(() => {
        if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ op: 1, d: null }));
      }, interval);
    }

    // server-requested heartbeat
    if (msg.op === 1) ws.send(JSON.stringify({ op: 1, d: null }));

    // INVALID_SESSION -> token is dead or the session was rate-limited
    if (msg.op === 9) {
      console.warn('[presence] invalid session for', userId, '— token expired or revoked');
      clearBeat();
      rec.closed = true; // don't auto-reconnect a dead token
      ws.close();
      try {
        onInvalid?.(userId);
      } catch {
        /* hook errors must not crash the socket */
      }
      return;
    }

    // READY confirms the identify took
    if (msg.t === 'READY') {
      rec.attempts = 0;
      console.log('[presence] broadcasting for', userId, '->', card?.title || '(idle)');
    }
  });

  ws.on('close', () => {
    clearBeat();
    const cur = sessions.get(userId);
    if (rec.closed || !cur || cur.ws !== ws) return;
    // exponential-ish backoff, capped, for transient drops
    rec.attempts += 1;
    const wait = Math.min(5000 * rec.attempts, 30000);
    setTimeout(() => {
      const still = sessions.get(userId);
      if (still && still.ws === ws) start(userId, token, still.card);
    }, wait);
  });

  ws.on('error', (e) => console.warn('[presence] ws error', userId, e.message));
  return rec;
}

// push a card change into a live session; start it if a token exists but no socket
function update(userId, card) {
  const rec = sessions.get(userId);
  if (!rec) {
    const token = vault.get(userId);
    if (!token) return false; // not linked -> nothing to push
    start(userId, token, card);
    return true;
  }
  rec.card = card;
  if (rec.ws.readyState === WebSocket.OPEN) rec.ws.send(JSON.stringify(presenceFrame(card)));
  return true;
}

// begin broadcasting from the vault (used on boot for every linked user)
function startFromVault(userId, card) {
  const token = vault.get(userId);
  if (!token) return false;
  start(userId, token, card);
  return true;
}

function stop(userId) {
  const rec = sessions.get(userId);
  if (!rec) return;
  rec.closed = true;
  if (rec.heartbeat) clearInterval(rec.heartbeat);
  try {
    if (rec.ws.readyState === WebSocket.OPEN) {
      rec.ws.send(JSON.stringify({ op: 3, d: { since: 0, activities: [], status: 'online', afk: false } }));
    }
    rec.ws.close();
  } catch {
    /* ignore */
  }
  sessions.delete(userId);
}

const isRunning = (userId) => sessions.has(userId);

module.exports = { start, startFromVault, update, stop, isRunning, activity, presenceFrame, setInvalidHook };
