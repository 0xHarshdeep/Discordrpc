// lang: JS, file: store.js — one card + one key per Discord user id. isolation is structural.
'use strict';
const fs = require('fs');
const crypto = require('crypto');

let mode = 'json';
let db = null;

// --- json fallback (dev / no MONGO_URL) ---
// path is absolute to THIS file, not the cwd — immune to where the process is launched from
const path = require('path');
const jpath = (p) => path.join(__dirname, `${p}.json`);
const jload = (p) =>
  fs.existsSync(jpath(p)) ? JSON.parse(fs.readFileSync(jpath(p), 'utf8')) : {};
const jsave = (p, d) => fs.writeFileSync(jpath(p), JSON.stringify(d, null, 2));

// --- mongo ---
async function connect() {
  if (!process.env.MONGO_URL) {
    mode = 'json';
    console.log('[store] json fallback (no MONGO_URL)');
    return;
  }
  const { MongoClient } = require('mongodb');
  const c = new MongoClient(process.env.MONGO_URL);
  await c.connect();
  db = c.db('rpcbot');
  await db.collection('cards').createIndex({ userId: 1 }, { unique: true });
  await db.collection('keys').createIndex({ userId: 1 }, { unique: true });
  mode = 'mongo';
  console.log('[store] mongo connected');
}

async function get(userId) {
  if (mode === 'mongo')
    return db.collection('cards').findOne({ userId }, { projection: { _id: 0 } });
  return jload('cards')[userId] ?? null;
}

async function put(userId, card) {
  const doc = { ...card, userId, updated: Date.now() };
  if (mode === 'mongo') {
    await db.collection('cards').updateOne({ userId }, { $set: doc }, { upsert: true });
    return doc;
  }
  const d = jload('cards');
  d[userId] = doc;
  jsave('cards', d);
  return doc;
}

// key -> the ONE user id it owns
async function verify(apiKey) {
  if (!apiKey) return null;
  if (mode === 'mongo') {
    const k = await db.collection('keys').findOne({ key: apiKey });
    return k?.userId ?? null;
  }
  const keys = jload('keys');
  const found = Object.entries(keys).find(([k]) => k === apiKey);
  return found?.[1]?.userId ?? null;
}

async function mint(userId) {
  const key = 'rop_' + crypto.randomBytes(24).toString('hex');
  if (mode === 'mongo') {
    await db.collection('keys').updateOne(
      { userId },
      { $set: { key, userId } },
      { upsert: true }
    );
    return key;
  }
  const d = jload('keys');
  for (const [k, v] of Object.entries(d)) if (v.userId === userId) delete d[k];
  d[key] = { userId };
  jsave('keys', d);
  return key;
}

// every user id that has a saved card — used to reattach presence on boot
async function listUsers() {
  if (mode === 'mongo') {
    const rows = await db.collection('cards').find({}, { projection: { userId: 1 } }).toArray();
    return rows.map((r) => r.userId).filter(Boolean);
  }
  return Object.keys(jload('cards'));
}

module.exports = { connect, get, put, verify, mint, listUsers };
