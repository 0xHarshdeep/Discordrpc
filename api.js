// lang: JS, file: api.js — every request resolves its key to ONE id; no endpoint accepts a target id
'use strict';
const express = require('express');
const store = require('./store');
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
  const { title, description, state, photo, buttons, type } = req.body ?? {};
  const card = await store.put(req.userId, {
    title,
    description,
    state,
    photo,
    buttons,
    type,
  });
  res.json(card);
});

module.exports = r;
