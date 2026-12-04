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
  ModalBuilder,
  TextInputBuilder,
  TextInputStyle,
  ActionRowBuilder,
} = require('discord.js');
const store = require('./store');
const api = require('./api');
const { paint, FIELD_LABELS } = require('./panel');
const { PRESETS, presetByIndex } = require('./presets');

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

// ---------- slash commands ----------
const rpcCmd = new SlashCommandBuilder()
  .setName('rpc')
  .setDescription('Open YOUR personal RPC control panel (only you can see it).');

const presetNames = Object.keys(PRESETS).slice(0, 25);
const presetCmd = new SlashCommandBuilder()
  .setName('preset')
  .setDescription('Load a premade game card onto your RPC.')
  .addStringOption((o) =>
    o
      .setName('game')
      .setDescription('Which game preset to load')
      .setRequired(true)
      .addChoices(...presetNames.map((n) => ({ name: n.slice(0, 100), value: n.slice(0, 100) })))
  );

// ---------- bot ----------
const client = new Client({ intents: [GatewayIntentBits.Guilds] });

client.once('clientReady', async () => {
  console.log('[boot] logged in as', client.user.tag);
  const rest = new REST({ version: '10' }).setToken(TOKEN);
  await rest.put(Routes.applicationGuildCommands(APP_ID, GUILD_ID), {
    body: [rpcCmd.toJSON(), presetCmd.toJSON()],
  });
  console.log('[rpc] slash commands registered');
});

client.on('interactionCreate', async (i) => {
  const who = { name: i.user.username, avatar: i.user.displayAvatarURL() };

  // ---- /rpc -> ephemeral panel, renders ONLY this user's card ----
  if (i.isChatInputCommand() && i.commandName === 'rpc') {
    const card = (await store.get(i.user.id)) ?? {};
    return i.reply({ flags: MessageFlags.Ephemeral, ...paint(card, who) });
  }

  // ---- /preset <game> -> load a premade card onto this user ----
  if (i.isChatInputCommand() && i.commandName === 'preset') {
    const game = i.options.getString('game');
    const preset = PRESETS[game];
    if (!preset) return i.reply({ flags: MessageFlags.Ephemeral, content: 'Unknown preset.' });
    await store.put(i.user.id, { ...preset });
    return i.reply({
      flags: MessageFlags.Ephemeral,
      content: `🎮 Loaded **${game}** onto your RPC. Open \`/rpc\` to tweak it.`,
      ...paint(preset, who),
    });
  }

  // ---- select menu: choose a field to edit ----
  if (i.isStringSelectMenu() && i.customId === 'rpc:category') {
    const field = i.values[0];
    return i.showModal(buildModal(field));
  }

  // ---- select menu: load a game preset ----
  if (i.isStringSelectMenu() && i.customId === 'rpc:preset') {
    const hit = presetByIndex(String(i.values[0]).replace('preset:', ''));
    if (!hit) return i.reply({ flags: MessageFlags.Ephemeral, content: 'Unknown preset.' });
    await store.put(i.user.id, { ...hit.card });
    return i.update(paint(hit.card, who));
  }

  // ---- buttons ----
  if (i.isButton()) {
    const field = i.customId.split(':')[1];

    // mint / show this user's OWN key
    if (field === 'key') {
      const key = await store.mint(i.user.id);
      return i.reply({
        flags: MessageFlags.Ephemeral,
        content:
          "Your private key — put it in your local client's `--key`:\n" +
          `\`\`\`${key}\`\`\`\nOnly ever touches YOUR card.`,
      });
    }

    // stop RPC (clear own card)
    if (field === 'stop') {
      await store.put(i.user.id, {});
      return i.update(paint({}, who));
    }

    // sync / reload -> re-render current state
    if (field === 'sync') {
      const card = (await store.get(i.user.id)) ?? {};
      return i.update(paint(card, who));
    }

    // timer -> open a modal to set elapsed start offset
    if (field === 'timer') return i.showModal(buildModal('timer'));

    // save current as preset -> snapshot stored under this user
    if (field === 'save') {
      const card = (await store.get(i.user.id)) ?? {};
      await store.put(i.user.id, card); // already persisted; confirm to user
      return i.reply({ flags: MessageFlags.Ephemeral, content: '💾 Saved as your current preset.' });
    }

    // reset -> wipe own card
    if (field === 'reset') {
      await store.put(i.user.id, {});
      return i.update(paint({}, who));
    }

    // any other field button -> modal
    if (FIELD_LABELS[field]) return i.showModal(buildModal(field));
  }

  // ---- modal submit -> write that field into the user's OWN card ----
  if (i.isModalSubmit()) {
    const field = i.customId.split(':')[1];
    const value = i.fields.getTextInputValue('value').trim();
    const card = (await store.get(i.user.id)) ?? {};

    if (field === 'title') card.title = value;
    else if (field === 'line1') card.state = value;
    else if (field === 'line2') card.description = value;
    else if (field === 'photo') card.photo = value;
    else if (field === 'status') card.status = value;
    else if (field === 'type') card.type = Math.max(0, Math.min(5, Number(value) || 0));
    else if (field === 'party') card.party = value || null;
    else if (field === 'timer') card.startedAt = Number(value) || Date.now();

    await store.put(i.user.id, card);
    return i.update(paint(card, who));
  }
});

// builds a modal for one editable field
function buildModal(field) {
  const labels = { ...FIELD_LABELS, timer: 'Elapsed start (ms epoch, blank = now)' };
  const modal = new ModalBuilder()
    .setCustomId(`rpcmodal:${field}`)
    .setTitle(`Edit ${(labels[field] || field).slice(0, 45)}`);
  const input = new TextInputBuilder()
    .setCustomId('value')
    .setLabel((labels[field] || field).slice(0, 45))
    .setStyle(TextInputStyle.Short)
    .setRequired(false)
    .setMaxLength(256);
  modal.addComponents(new ActionRowBuilder().addComponents(input));
  return modal;
}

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
