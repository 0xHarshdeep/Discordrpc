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

// validate a pasted token against Discord before we ever store it.
// returns { ok, user } on success, { ok:false, code } on failure.
// uses the same client properties a real client sends so Discord accepts the call.
async function validate(rawToken) {
  const token = String(rawToken).trim().replace(/^"|"$/g, '').replace(/^Bearer\s+/i, '');
  // shape check first: user tokens are 3 base64url segments split by '.'
  if (token.split('.').length < 3) return { ok: false, code: 'shape' };
  try {
    const r = await fetch('https://discord.com/api/v9/users/@me', {
      headers: {
        authorization: token,
        'user-agent':
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) discord/1.0.9025 Chrome/120.0.0.0 Electron/28.0.0 Safari/537.36',
      },
    });
    if (r.status === 200) {
      const user = await r.json();
      return { ok: true, token, user: { id: user.id, username: user.username } };
    }
    return { ok: false, code: r.status === 401 ? 'unauthorized' : 'http_' + r.status };
  } catch (e) {
    return { ok: false, code: 'network' };
  }
}

module.exports = { put, get, has, remove, encrypt, decrypt, validate };
