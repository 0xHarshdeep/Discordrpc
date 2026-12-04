// lang: JS (Node 18+), file: client.js, target: the USER'S OWN machine with Discord Desktop running
// *discord-rpc writes to THIS machine's discord-ipc-N — it can never reach another user's pipe*
'use strict';
const RPC = require('discord-rpc');

const CLIENT_ID = process.env.APP_ID;    // your registered app id
const API_KEY = process.env.RPC_KEY;     // this user's own rop_... key
const API_BASE = process.env.API_BASE;   // https://<panel-host>/api/card

if (!CLIENT_ID || !API_KEY || !API_BASE) {
  console.error('[rpc] set APP_ID, RPC_KEY, API_BASE');
  process.exit(1);
}

const rpc = new RPC.Client({ transport: 'ipc' });

async function pullCard() {
  const r = await fetch(API_BASE, { headers: { 'x-api-key': API_KEY } });
  if (!r.ok) throw new Error('card fetch failed: ' + r.status);
  return r.json(); // { title, state, description, photo, buttons, type }
}

// type codes: 0 Playing 1 Streaming 2 Listening 3 Watching 4 Custom 5 Competing
async function apply(card) {
  const activity = {
    details: card.title || 'Custom RPC',
    state: card.state || card.description || ' ',
    largeImageKey: card.photo || 'gta6',
    largeImageText: card.title || 'RPC',
    instance: false,
  };
  if (typeof card.type === 'number') activity.type = card.type;
  if (Array.isArray(card.buttons) && card.buttons.length) {
    activity.buttons = card.buttons.slice(0, 2); // client truncates past 2
  }
  await rpc.setActivity(activity);
  console.log('[rpc] applied:', activity.details);
}

rpc.on('ready', async () => {
  console.log('[rpc] connected as', rpc.user.username);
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
