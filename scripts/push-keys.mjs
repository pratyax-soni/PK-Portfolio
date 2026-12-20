#!/usr/bin/env node
/**
 * Put the site's keys in place from ONE file: `keys.local.env` (git-ignored, never committed).
 *
 *   pnpm keys            → uploads the secrets to the live Worker, saves the site key in .env,
 *                           then empties the secret values in keys.local.env.
 *   pnpm keys --dry-run   → checks the file and says what it would do. Uploads nothing.
 *
 * Values are never printed. Empty lines in the file are skipped, so you can update one key at a time.
 * GEMINI_API_KEY / GROQ_API_KEY are the chatbot's free AI keys.
 * ADMIN_PASSWORD is the password for the owner dashboard at /admin (at least 10 characters).
 * The Turnstile SITE key is public: it lives in .env and is built into the page, so changing it needs a
 * rebuild + deploy (the script tells you). The two secrets take effect at once, with no deploy.
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const KEYS_FILE = path.join(root, 'keys.local.env');
const ENV_FILE = path.join(root, '.env');
const dryRun = process.argv.includes('--dry-run');

const ADMIN_BLOCK = `
# Password for your dashboard at /admin. At least 10 characters; a long phrase is best.
# Choose a new one: never reuse a password from another account.
ADMIN_PASSWORD=
`;

const CHAT_BLOCK = `
# Website chatbot (free keys). Either one works; with both, Groq is the backup when Gemini is busy.
# Google AI Studio → Get API key: https://aistudio.google.com/apikey (starts with AIza or AQ.)
GEMINI_API_KEY=
# Groq → API Keys: https://console.groq.com/keys (starts with gsk_)
GROQ_API_KEY=
`;

const TEMPLATE = `# Paste your keys after the = signs, save this file, then run:  pnpm keys
# This file is git-ignored and is never uploaded anywhere except Cloudflare.
# After a successful upload the two secret values below are erased again.
# Leave a line empty to keep the key that's already live.

# Brevo → Settings → SMTP & API → API keys (starts with xkeysib-)
BREVO_API_KEY=

# Cloudflare → Turnstile → your widget → Secret Key
TURNSTILE_SECRET=

# Cloudflare → Turnstile → your widget → Site Key (public; built into the page)
PUBLIC_TURNSTILE_SITE_KEY=
${ADMIN_BLOCK}${CHAT_BLOCK}`;

if (!existsSync(KEYS_FILE)) {
  writeFileSync(KEYS_FILE, TEMPLATE);
  console.log(`Created keys.local.env. Paste your keys into it, save, then run: pnpm keys`);
  process.exit(0);
}

// Files made before the dashboard existed get the new line added, so it's there to fill in.
if (!/^\s*ADMIN_PASSWORD\s*=/m.test(readFileSync(KEYS_FILE, 'utf8'))) {
  writeFileSync(KEYS_FILE, readFileSync(KEYS_FILE, 'utf8').trimEnd() + '\n' + ADMIN_BLOCK);
  console.log('Added an ADMIN_PASSWORD line to keys.local.env for the dashboard.');
}

if (!/^\s*GEMINI_API_KEY\s*=/m.test(readFileSync(KEYS_FILE, 'utf8'))) {
  writeFileSync(KEYS_FILE, readFileSync(KEYS_FILE, 'utf8').trimEnd() + '\n' + CHAT_BLOCK);
  console.log('Added GEMINI_API_KEY and GROQ_API_KEY lines to keys.local.env for the chatbot.');
}

/** KEY=value lines, ignoring comments, a byte-order mark, spaces and surrounding quotes. */
const parse = (text) =>
  Object.fromEntries(
    text
      .replace(/^﻿/, '')
      .split(/\r?\n/)
      .map((l) => l.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/))
      .filter(Boolean)
      .map(([, k, v]) => [k, v.replace(/^(['"])(.*)\1$/, '$2')]),
  );

const keys = parse(readFileSync(KEYS_FILE, 'utf8'));
const brevo = keys.BREVO_API_KEY ?? '';
const tsSecret = keys.TURNSTILE_SECRET ?? '';
const siteKey = keys.PUBLIC_TURNSTILE_SITE_KEY ?? '';
const adminPassword = keys.ADMIN_PASSWORD ?? '';
const gemini = keys.GEMINI_API_KEY ?? '';
const groq = keys.GROQ_API_KEY ?? '';

// Catch the usual mix-ups before anything is uploaded.
const problems = [];
if (brevo && brevo.startsWith('xsmtpsib-')) problems.push('BREVO_API_KEY is an SMTP key (xsmtpsib-). The site needs an API key (xkeysib-).');
else if (brevo && !brevo.startsWith('xkeysib-')) problems.push('BREVO_API_KEY should start with xkeysib-.');
if (tsSecret && !tsSecret.startsWith('0x')) problems.push('TURNSTILE_SECRET should start with 0x.');
if (siteKey && !siteKey.startsWith('0x')) problems.push('PUBLIC_TURNSTILE_SITE_KEY should start with 0x.');
if (tsSecret && siteKey && tsSecret === siteKey) problems.push('TURNSTILE_SECRET and the site key are the same: the secret is the longer one.');
if (tsSecret && siteKey && tsSecret.length <= siteKey.length) problems.push('TURNSTILE_SECRET looks shorter than the site key. They may be swapped.');
if (adminPassword && adminPassword.length < 10) problems.push('ADMIN_PASSWORD must be at least 10 characters.');
if (adminPassword && [brevo, tsSecret].includes(adminPassword)) problems.push('ADMIN_PASSWORD must not be the same as another key.');
// Google keys come in two formats: older ones start with AIza, newer ones with AQ.
if (gemini && !/^(AIza|AQ\.)[A-Za-z0-9._-]{20,}$/.test(gemini)) problems.push('GEMINI_API_KEY should start with AIza or AQ. (copy it from aistudio.google.com/apikey).');
if (groq && !groq.startsWith('gsk_')) problems.push('GROQ_API_KEY should start with gsk_ (copy it from console.groq.com/keys).');
if (problems.length) {
  console.error('Nothing uploaded. Please fix keys.local.env:\n  - ' + problems.join('\n  - '));
  process.exit(1);
}

const secrets = {};
if (brevo) secrets.BREVO_API_KEY = brevo;
if (tsSecret) secrets.TURNSTILE_SECRET = tsSecret;
if (adminPassword) secrets.ADMIN_PASSWORD = adminPassword;
if (gemini) secrets.GEMINI_API_KEY = gemini;
if (groq) secrets.GROQ_API_KEY = groq;

const envText = existsSync(ENV_FILE) ? readFileSync(ENV_FILE, 'utf8').replace(/^﻿/, '') : '';
const currentSiteKey = parse(envText).PUBLIC_TURNSTILE_SITE_KEY ?? '';
const siteKeyChanges = Boolean(siteKey) && siteKey !== currentSiteKey;

if (!Object.keys(secrets).length && !siteKeyChanges) {
  console.log('Nothing to do: every key line in keys.local.env is empty (or the site key is already set).');
  process.exit(0);
}

console.log(dryRun ? 'Dry run. Would do:' : 'Doing:');
for (const name of Object.keys(secrets)) console.log(`  - upload ${name} to the live Worker`);
if (siteKeyChanges) console.log('  - save the new site key in .env (then the site needs a rebuild + deploy)');
if (dryRun) process.exit(0);

// 1. Secrets → Cloudflare in one request. Sent on stdin, so they never appear in a command line or file.
if (Object.keys(secrets).length) {
  const wrangler = path.join(root, 'node_modules', 'wrangler', 'bin', 'wrangler.js');
  const r = spawnSync(process.execPath, [wrangler, 'secret', 'bulk', '--env', ''], {
    cwd: root,
    input: JSON.stringify(secrets),
    encoding: 'utf8',
    env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' },
  });
  let out = `${r.stdout ?? ''}${r.stderr ?? ''}`;
  for (const v of Object.values(secrets)) out = out.split(v).join('[hidden]');
  if (r.status !== 0) {
    console.error('Upload failed. Nothing was erased from keys.local.env.\n' + out.trim().split('\n').slice(-8).join('\n'));
    process.exit(1);
  }
  console.log(`  ✓ uploaded: ${Object.keys(secrets).join(', ')} (live now, no deploy needed)`);
}

// 2. Site key → .env (written without a byte-order mark, which would hide the first line from the build).
if (siteKeyChanges) {
  const line = `PUBLIC_TURNSTILE_SITE_KEY=${siteKey}`;
  const next = /^PUBLIC_TURNSTILE_SITE_KEY=.*$/m.test(envText)
    ? envText.replace(/^PUBLIC_TURNSTILE_SITE_KEY=.*$/m, line)
    : `${envText.trimEnd()}\n${line}\n`.replace(/^\n/, '');
  writeFileSync(ENV_FILE, next);
  console.log('  ✓ site key saved in .env. Rebuild and deploy so the page uses it.');
}

// 3. Erase the secrets from the file, keeping its comments (the site key is public, so it stays).
writeFileSync(
  KEYS_FILE,
  readFileSync(KEYS_FILE, 'utf8').replace(/^(\s*(?:BREVO_API_KEY|TURNSTILE_SECRET|ADMIN_PASSWORD|GEMINI_API_KEY|GROQ_API_KEY)\s*=).*$/gm, '$1'),
);
console.log('  ✓ secret values erased from keys.local.env');
if (secrets.GEMINI_API_KEY || secrets.GROQ_API_KEY) console.log('  Chatbot: open the live site and click "Ask us" to try it.');
if (secrets.ADMIN_PASSWORD) console.log('  Dashboard: open /admin on the live site and sign in with that password.');
