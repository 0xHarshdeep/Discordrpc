// lang: JS (Node 18+), file: vault.js
// Per-user USER TOKEN vault. Tokens are encrypted at rest with AES-256-GCM;
// the 32-byte key is derived from TOKEN_VAULT_KEY (env, sha256). Plaintext
// tokens are NEVER returned to Discord and NEVER logged.
//
// *Design note (set-and-forget model Sam chose): the panel host CAN decrypt
// these — that is the whole point of storing them. Only ever store a member's
// OWN token, scoped to their own user id, and let them revoke by re-linking.*
'use strict';
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');

const FILE = path.join(__dirname, 'tokens.json');
const load = () => (fs.existsSync(FILE) ? JSON.parse(fs.readFileSync(FILE, 'utf8')) : {});
const save = (d) => fs.writeFileSync(FILE, JSON.stringify(d), { mode: 0o600 });

// 32-byte key. Missing env => ephemeral key, so tokens die on restart (loud warning).
let KEY;
if (process.env.TOKEN_VAULT_KEY) {
  KEY = crypto.createHash('sha256').update(process.env.TOKEN_VAULT_KEY).digest();
} else {
  KEY = crypto.randomBytes(32);
  console.warn('[vault] TOKEN_VAULT_KEY not set — stored tokens will NOT survive a restart');
}

// AES-256-GCM: iv(12) || tag(16) || ciphertext, base64. Fresh iv per write.
function encrypt(plain) {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', KEY, iv);
  const enc = Buffer.concat([c.update(String(plain), 'utf8'), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString('base64');
}

function decrypt(blob) {
  const b = Buffer.from(blob, 'base64');
  const iv = b.subarray(0, 12);
  const tag = b.subarray(12, 28);
  const enc = b.subarray(28);
  const d = crypto.createDecipheriv('aes-256-gcm', KEY, iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
}

// put/get/has/remove are synchronous — the vault is a single small json file.
const put = (userId, token) => {
  const d = load();
  d[userId] = encrypt(token);
  save(d);
};
const get = (userId) => {
  const d = load();
  if (!d[userId]) return null;
  try {
    return decrypt(d[userId]);
  } catch {
    return null; // key rotated / corrupt blob -> treat as unlinked
  }
};
const has = (userId) => !!load()[userId];
const remove = (userId) => {
  const d = load();
  delete d[userId];
  save(d);
};

module.exports = { put, get, has, remove, encrypt, decrypt };
