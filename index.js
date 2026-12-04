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
const vault = require('./vault');
const presence = require('./presence');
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

  // reattach presence for everyone who was linked before this restart
  try {
    const users = await store.listUsers();
    let n = 0;
    for (const userId of users) {
      if (!vault.has(userId)) continue;
      const card = (await store.get(userId)) ?? {};
      if (presence.startFromVault(userId, card)) n += 1;
    }
    console.log(`[presence] reattached ${n} linked account(s)`);
  } catch (e) {
    console.warn('[presence] reattach failed:', e.message);
  }
});

client.on('interactionCreate', async (i) => {
  const who = { id: i.user.id, name: i.user.username, avatar: i.user.displayAvatarURL() };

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
    presence.update(i.user.id, preset); // push to their gateway session if linked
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
    presence.update(i.user.id, hit.card);
    return i.update(paint(hit.card, who));
  }

  // ---- buttons ----
  if (i.isButton()) {
    const field = i.customId.split(':')[1];

    // Link / Re-Link account -> modal that collects the user token
    if (field === 'key') {
      const linked = vault.has(i.user.id);
      const modal = new ModalBuilder()
        .setCustomId('rpclink')
        .setTitle(linked ? 'Re-Link Discord Account' : 'Link Discord Account');
      const input = new TextInputBuilder()
        .setCustomId('token')
        .setLabel('Your Discord USER token (not bot token)')
        .setStyle(TextInputStyle.Paragraph)
        .setRequired(true)
        .setMaxLength(200);
      modal.addComponents(new ActionRowBuilder().addComponents(input));
      return i.showModal(modal);
    }

    // unlink -> wipe token + stop that user's socket
    if (field === 'unlink') {
      vault.remove(i.user.id);
      presence.stop(i.user.id);
      return i.reply({ flags: MessageFlags.Ephemeral, content: '🚪 Account unlinked. Token deleted.' });
    }

    // start / stop the presence socket for this user only
    if (field === 'start') {
      const token = vault.get(i.user.id);
      if (!token)
        return i.reply({ flags: MessageFlags.Ephemeral, content: 'No account linked. Hit **Link Account** first.' });
      const card = (await store.get(i.user.id)) ?? {};
      presence.start(i.user.id, token, card);
      return i.update(paint(card, who));
    }

    if (field === 'stop') {
      const card = (await store.get(i.user.id)) ?? {};
      presence.stop(i.user.id);
      return i.update(paint(card, who));
    }

    // sync / reload -> re-render current state
    if (field === 'sync') {
      const card = (await store.get(i.user.id)) ?? {};
      return i.update(paint(card, who));
    }

    // save current card -> persist + push (no token needed to store a card)
    if (field === 'save') {
      const card = (await store.get(i.user.id)) ?? {};
      await store.put(i.user.id, card);
      presence.update(i.user.id, card);
      return i.reply({ flags: MessageFlags.Ephemeral, content: '💾 Card saved and pushed.' });
    }

    // reset -> wipe own card
    if (field === 'reset') {
      await store.put(i.user.id, {});
      presence.update(i.user.id, {});
      return i.update(paint({}, who));
    }

    // any other field button -> modal
    if (FIELD_LABELS[field]) return i.showModal(buildModal(field));
  }

  // ---- modal submit: field edit OR token link ----
  if (i.isModalSubmit()) {
    // token link modal
    if (i.customId === 'rpclink') {
      const token = i.fields.getTextInputValue('token').trim();
      // strip a wrapping "..." and any accidental "Bearer " prefix
      vault.put(i.user.id, token.replace(/^"|"$/g, '').replace(/^Bearer\s+/i, ''));
      const card = (await store.get(i.user.id)) ?? {};
      presence.start(i.user.id, vault.get(i.user.id), card);
      return i.reply({
        flags: MessageFlags.Ephemeral,
        content:
          token.includes('.')
            ? '🔑 Account linked — presence engine attached. Re-open `/rpc` to see it live.'
            : '🔑 Saved, but that does not look like a Discord token (expected 3 dot-separated parts). Re-link if it fails.',
      });
    }

    // field edit modal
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
    presence.update(i.user.id, card); // live-update the running session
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
