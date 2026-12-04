// lang: JS (Node 18+), file: index.js, target: Wispbyte nodejs_19
// *discord.js v14 needs the GUILDS intent enabled in the Dev Portal, not just in code*
'use strict';
require('dotenv').config();

const express = require('express');
const {
  Client,
  GatewayIntentBits,
  REST,
  Routes,
  SlashCommandBuilder,
  MessageFlags,
} = require('discord.js');
const store = require('./store');
const api = require('./api');

const TOKEN = process.env.DISCORD_TOKEN;
const APP_ID = process.env.APP_ID;
const GUILD_ID = process.env.GUILD_ID;
if (!TOKEN || !APP_ID || !GUILD_ID) {
  console.error('[boot] missing DISCORD_TOKEN / APP_ID / GUILD_ID');
  process.exit(1);
}

// ---------- web api + editor ----------
const app = express();
app.use(express.json());
app.use(express.static('public'));
app.use('/api/card', api);

// ---------- slash command ----------
const rpcCmd = new SlashCommandBuilder()
  .setName('rpc')
  .setDescription('Get your private RPC api_key (sent by DM).');

// ---------- bot ----------
const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once('clientReady', async () => {
  console.log('[boot] logged in as', client.user.tag);
  const rest = new REST({ version: '10' }).setToken(TOKEN);
  await rest.put(Routes.applicationGuildCommands(APP_ID, GUILD_ID), {
    body: [rpcCmd.toJSON()],
  });
  console.log('[rpc] slash command registered');
});

client.on('interactionCreate', async (i) => {
  if (!i.isChatInputCommand() || i.commandName !== 'rpc') return;
  try {
    const key = await store.mint(i.user.id); // one key per user, re-mint replaces
    await i.user.send(
      `Your private RPC key (keep secret):\n\`\`\`${key}\`\`\`\n` +
        `Paste it into the web editor at your panel URL + your local client's RPC_KEY. ` +
        `It only ever touches YOUR card.`
    );
    await i.reply({ flags: MessageFlags.Ephemeral, content: 'Check your DMs — key sent.' });
  } catch (e) {
    await i.reply({
      flags: MessageFlags.Ephemeral,
      content: 'Could not DM you. Enable "Allow DMs from server members".',
    });
  }
});

// ---------- boot ----------
(async () => {
  await store.connect();
  // port is pinned to the panel's exposed allocation (12173) so the
  // subdomain rpcbot.wispbyte.app reaches it even with no PORT variable set;
  // env PORT overrides when present.
  const PORT = Number(process.env.PORT) || 12173;
  app.listen(PORT, () => console.log('[api] up on :' + PORT));
  await client.login(TOKEN);
})();
