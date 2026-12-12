// Export leads to CSV.
//   pnpm leads:export            → local database (dev)
//   pnpm leads:export --remote   → production D1 (needs `pnpm wrangler login`)
// Writes leads-YYYY-MM-DD.csv in the project folder (git-ignored). The file holds personal data:
// keep it off shared drives and delete it when you are done.
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { writeFileSync } from 'node:fs';

const remote = process.argv.includes('--remote');
const sql =
  'SELECT id, created_at, name, email, phone, company, service, message, notified_at, ack_sent_at, email_error FROM leads ORDER BY id';
const args = ['d1', 'execute', 'DB', '--json', '--command', sql];
args.push(...(remote ? ['--remote'] : ['--local', '--persist-to', '.cloudflare/state']));

// Run wrangler's own script with Node, no shell: the SQL stays one argument on every OS.
const wrangler = fileURLToPath(new URL('../node_modules/wrangler/bin/wrangler.js', import.meta.url));
const out = execFileSync(process.execPath, [wrangler, ...args], {
  encoding: 'utf8',
  env: { ...process.env, WRANGLER_HIDE_BANNER: 'true' },
  maxBuffer: 64 * 1024 * 1024,
});
const rows = JSON.parse(out.slice(out.indexOf('[')))[0]?.results ?? [];

// Quote every cell; prefix cells that a spreadsheet would run as a formula.
const cell = (v) => {
  let s = v == null ? '' : String(v);
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};
const cols = ['id', 'created_at', 'name', 'email', 'phone', 'company', 'service', 'message', 'notified_at', 'ack_sent_at', 'email_error'];
const csv = [cols.join(','), ...rows.map((r) => cols.map((c) => cell(r[c])).join(','))].join('\r\n');

const file = `leads-${new Date().toISOString().slice(0, 10)}.csv`;
writeFileSync(file, '﻿' + csv); // BOM so Excel reads UTF-8 (Hindi names, ₹) correctly
console.log(`${rows.length} lead(s) → ${file}${remote ? ' (production)' : ' (local)'}`);
