// lang: JS, file: api.js — every request resolves its key to ONE id; no endpoint accepts a target id
'use strict';
const express = require('express');
const store = require('./store');
const vault = require('./vault');
const presence = require('./presence');
const r = express.Router();

async function auth(req, res, next) {
  try {
    const userId = await store.verify(req.header('x-api-key') || '');
    if (!userId) return res.status(401).json({ error: 'bad or missing key' });
    req.userId = userId; // the only id this request can ever act on
    next();
  } catch (e) {
    res.status(500).json({ error: 'auth error' });
  }
}

r.get('/', auth, async (req, res) =>
  res.json((await store.get(req.userId)) ?? {})
);

r.put('/', auth, async (req, res) => {
  const { title, state, description, photo, buttons, type, party, status, startedAt } =
    req.body ?? {};
  const card = await store.put(req.userId, {
    title,
    state,
    description,
    photo,
    buttons,
    type,
    party,
    status,
    startedAt,
  });
  // push the new card into this user's own gateway session (no-op if unlinked)
  try {
    presence.update(req.userId, card);
  } catch (e) {
    console.warn('[api] presence push failed:', e.message);
  }
  res.json(card);
});

// ---- token link endpoint (used by the /link page) ----
// The identity IS the token's owner: we validate against Discord, take the id
// Discord returns, and store ONLY against that id. No caller-supplied id is ever
// trusted, so one member can never link a card onto another member.
r.post('/link', async (req, res) => {
  const token = (req.body ?? {}).token;
  if (!token) return res.status(400).json({ ok: false, error: 'no token' });
  const v = await vault.validate(token);
  if (!v.ok) {
    const msg =
      v.code === 'shape'
        ? 'that is not a Discord token (expected 3 dot-separated parts)'
        : v.code === 'unauthorized'
        ? 'token rejected by Discord — copy a fresh one'
        : v.code === 'network'
        ? 'could not reach Discord to validate'
        : 'validation failed (' + v.code + ')';
    return res.status(200).json({ ok: false, error: msg });
  }
  const userId = v.user.id; // the owner, straight from Discord
  vault.put(userId, v.token);
  const card = (await store.get(userId)) ?? {};
  try {
    presence.start(userId, v.token, card);
  } catch (e) {
    console.warn('[api] presence start failed:', e.message);
  }
  res.json({ ok: true, user: v.user });
});

module.exports = r;
