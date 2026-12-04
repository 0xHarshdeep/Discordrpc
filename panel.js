// lang: JS, file: panel.js — renders the "DISCORD RPC ENGINE" cockpit + controls
// Matches the reference layout: header sections, config block, buttons/party rows,
// a category select menu, and the control button rows. Ephemeral per user.
'use strict';
const {
  EmbedBuilder,
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  StringSelectMenuBuilder,
} = require('discord.js');
const { presetOptions } = require('./presets');
const vault = require('./vault');
const presence = require('./presence');

const TYPES = ['Playing', 'Streaming', 'Listening', 'Watching', 'Custom', 'Competing'];

// one-line formatted field for the ```ini config block
const line = (k, v) => `[${String(k).padEnd(5)}] ${v}`;

function paint(card, user) {
  const has = !!card.title;
  const linked = vault.has(user.id);
  const live = presence.isRunning(user.id);
  const tIdx = typeof card.type === 'number' ? card.type : 0;
  const typeName = `${TYPES[tIdx] ?? 'Playing'} (Mode ${tIdx})`;

  const buttons = Array.isArray(card.buttons) && card.buttons.length
    ? card.buttons.map((b) => `\`${b.label ?? b}\``).join(', ')
    : '`none`';
  const party = card.party ? String(card.party) : '1 of 4';

  // engine is only truly LIVE when a token is linked AND a socket is up
  const engineLine = live
    ? '🟢 **ENGINE BROADCASTING** — Rich Presence is live on your account.'
    : linked
    ? '🟡 **ENGINE LINKED** — token saved, socket starting/retrying.'
    : '🔴 **ENGINE IDLE** — no account linked. Hit **Link Account** below.';

  const embed = new EmbedBuilder()
    .setColor(linked && has ? 0x57f287 : 0x2b2d31)
    .setAuthor({ name: (user.name || 'RPC').slice(0, 60), iconURL: user.avatar ?? undefined })
    .setTitle('◆ DISCORD RPC ENGINE ◆')
    .setDescription(
      '*Advanced Rich Presence, Protocol Spoofing & Custom Activity Controller*\n\n' +
        `• **Engine:** \`COMPONENTS_V2\`  |  **Vault:** \`AES-256-GCM\`  |  **Worker:** \`main\`\n\n` +
        engineLine +
        '\n\n> **TELEMETRY & AUTHENTICATION**\n' +
        (linked ? '🟢' : '🟡') +
        ` Main (**${user.name ?? 'unknown'}**) — ${
          linked ? (has ? 'LINKED + CARD SET' : 'LINKED, NO CARD') : 'NOT LINKED'
        }\n\n` +
        '> **ACTIVE PRESENCE CONFIGURATION**\n' +
        '```ini\n' +
        line('NAME', card.title ?? '—') + '\n' +
        line('TYPE', typeName) + '\n' +
        line('L1', card.state ?? '—') + '\n' +
        line('L2', card.description ?? '—') + '\n' +
        line('IMG', card.photo || 'none') + '\n' +
        line('BAR', card.buttons ? 'ENABLED' : 'DISABLED') + '\n' +
        '```'
    )
    .addFields(
      { name: '\u200b', value: `> **Buttons:** ${buttons}`, inline: false },
      { name: '\u200b', value: `> **Party:** ${party} Players`, inline: true },
      { name: 'Status Badge', value: live ? '`online`' : '`idle`', inline: true },
      {
        name: 'Custom Status',
        value: card.status ? `\`${card.status}\`` : '`none set`',
        inline: true,
      }
    )
    .setThumbnail(user.avatar ?? null)
    .setFooter({ text: 'Your token only ever drives YOUR account.' });

  // row 1 — use / re-link either mode
  const row1 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('rpc:stop').setLabel('Stop RPC').setEmoji('🛑').setStyle(ButtonStyle.Danger),
    new ButtonBuilder().setCustomId('rpc:start').setLabel('Start RPC').setEmoji('▶️').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('rpc:sync').setLabel('Sync / Reload').setEmoji('🔄').setStyle(ButtonStyle.Secondary),
    new ButtonBuilder()
      .setCustomId('rpc:key')
      .setLabel(linked ? 'Re-Link Account' : 'Link Account')
      .setEmoji('🔑')
      .setStyle(linked ? ButtonStyle.Secondary : ButtonStyle.Primary)
  );

  // row 2 — category picker
  const menu = new StringSelectMenuBuilder()
    .setCustomId('rpc:category')
    .setPlaceholder('Select a configuration category...')
    .addOptions(
      { label: 'Title', value: 'title', emoji: '📝' },
      { label: 'Line 1 (details)', value: 'line1', emoji: '💬' },
      { label: 'Line 2 (state)', value: 'line2', emoji: '💬' },
      { label: 'Photo', value: 'photo', emoji: '🖼️' },
      { label: 'Type', value: 'type', emoji: '🎮' },
      { label: 'Party', value: 'party', emoji: '🔗' },
      { label: 'Custom Status', value: 'status', emoji: '✨' }
    );
  const row2 = new ActionRowBuilder().addComponents(menu);

  // row 2b — premade game presets
  const presetMenu = new StringSelectMenuBuilder()
    .setCustomId('rpc:preset')
    .setPlaceholder('🎮 Load a premade game preset...')
    .addOptions(presetOptions());
  const rowPreset = new ActionRowBuilder().addComponents(presetMenu);

  const row3 = new ActionRowBuilder().addComponents(
    new ButtonBuilder().setCustomId('rpc:save').setLabel('Save Card').setEmoji('💾').setStyle(ButtonStyle.Success),
    new ButtonBuilder().setCustomId('rpc:unlink').setLabel('Unlink Account').setEmoji('🚪').setStyle(ButtonStyle.Danger)
  );

  return { embeds: [embed], components: [row1, row2, rowPreset, row3] };
}

const FIELD_LABELS = {
  title: 'Title',
  line1: 'Line 1 (details)',
  line2: 'Line 2 (state)',
  photo: 'Photo (asset key or https url)',
  type: 'Type code 0-5 (0 play 1 stream 2 listen 3 watch 4 custom 5 compete)',
  party: 'Party as current/max, e.g. 1/4',
  status: 'Custom status text',
};

module.exports = { paint, FIELD_LABELS, TYPES };

