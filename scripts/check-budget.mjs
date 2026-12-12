#!/usr/bin/env node
/**
 * JS budget gate. For every built HTML page, adds up the gzipped JavaScript the page loads
 * up front: inline scripts, <script src>, modulepreload links, island component/renderer URLs,
 * and every file those statically import. Dynamic import() chunks are not counted (they load
 * on interaction). Fails (exit 1) if any page goes over the budget.
 *
 * Usage: pnpm build && pnpm check:budget
 */
import { readFileSync, readdirSync, statSync, existsSync } from 'node:fs';
import { join, dirname, resolve, relative, posix } from 'node:path';
import { gzipSync } from 'node:zlib';

const BUDGET_KB = 120;
const SKIP_PAGES = [/^keystatic\//]; // the CMS admin is not a public page

// Where the built static files are: the Cloudflare adapter (v15+) writes them to
// .cloudflare/output/.../assets; older adapters use dist/client; plain static builds use dist/.
const candidates = ['.cloudflare/output/v1/workers/default/assets', 'dist/client', 'dist'].map((d) =>
  resolve(d),
);
const clientDir = candidates.find((d) => existsSync(d) && walkHtml(d));
if (!clientDir) {
  console.error('No built pages found. Run `pnpm build` first.');
  process.exit(1);
}
function walkHtml(dir) {
  return readdirSync(dir, { recursive: true }).some((f) => String(f).endsWith('.html'));
}

const walk = (dir) =>
  readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });

const files = walk(clientDir);
const pages = files.filter((f) => f.endsWith('.html'));
const gz = (buf) => gzipSync(buf, { level: 9 }).length;
const kb = (n) => (n / 1024).toFixed(1);

const sizeCache = new Map();
const importsCache = new Map();

/** Static imports of a JS file: `import "./x.js"`, `from "./x.js"`, `export * from "./x.js"`. */
function staticImports(absFile) {
  if (importsCache.has(absFile)) return importsCache.get(absFile);
  const src = readFileSync(absFile, 'utf8');
  const found = new Set();
  const re = /(?:^|[;\s}])(?:import|export)\s*(?:[\w*{}\s,$]+\s*from\s*)?["']([^"']+\.m?js)["']/g;
  for (const m of src.matchAll(re)) {
    if (m[1].startsWith('.') || m[1].startsWith('/')) found.add(resolveUrl(m[1], absFile));
  }
  const list = [...found].filter(Boolean);
  importsCache.set(absFile, list);
  return list;
}

function resolveUrl(url, fromFile) {
  if (/^(https?:)?\/\//.test(url)) return null; // third-party: reported separately
  const clean = url.split(/[?#]/)[0];
  const abs = clean.startsWith('/') ? join(clientDir, clean) : resolve(dirname(fromFile), clean);
  return existsSync(abs) ? abs : null;
}

function fileGzip(abs) {
  if (!sizeCache.has(abs)) sizeCache.set(abs, gz(readFileSync(abs)));
  return sizeCache.get(abs);
}

let failed = false;
const rows = [];

for (const page of pages) {
  const rel = relative(clientDir, page).split('\\').join(posix.sep);
  if (SKIP_PAGES.some((r) => r.test(rel))) continue;
  const html = readFileSync(page, 'utf8');

  let inlineBytes = 0;
  for (const m of html.matchAll(
    /<script\b(?![^>]*\bsrc=)(?![^>]*type="application\/(?:ld\+)?json")[^>]*>([\s\S]*?)<\/script>/g,
  )) {
    if (m[1].trim()) inlineBytes += gz(Buffer.from(m[1]));
  }

  const entryUrls = new Set();
  const thirdParty = new Set();
  const attr = (re) => {
    for (const m of html.matchAll(re)) {
      const u = m[1].replace(/&amp;/g, '&');
      if (/^(https?:)?\/\//.test(u)) thirdParty.add(u);
      else entryUrls.add(u);
    }
  };
  attr(/<script\b[^>]*\bsrc="([^"]+)"/g);
  attr(/<link\b[^>]*rel="modulepreload"[^>]*href="([^"]+)"/g);
  attr(/<link\b[^>]*href="([^"]+)"[^>]*rel="modulepreload"/g);
  attr(/\bcomponent-url="([^"]+)"/g);
  attr(/\brenderer-url="([^"]+)"/g);

  const seen = new Set();
  const queue = [...entryUrls].map((u) => resolveUrl(u, page)).filter(Boolean);
  while (queue.length) {
    const f = queue.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    queue.push(...staticImports(f));
  }

  const external = [...seen].reduce((sum, f) => sum + fileGzip(f), 0);
  const total = external + inlineBytes;
  const over = total > BUDGET_KB * 1024;
  if (over || thirdParty.size > 0) failed = true;
  rows.push({ page: rel, files: seen.size, inline: inlineBytes, total, over, thirdParty: [...thirdParty] });
}

const allJs = files.filter((f) => /\.m?js$/.test(f) && !/(^|[\\/])keystatic/.test(relative(clientDir, f)));
const allJsGz = allJs.reduce((s, f) => s + fileGzip(f), 0);

console.log(`\nJS budget: ${BUDGET_KB} KB gzipped per page (initial load)\n`);
const width = Math.max(4, ...rows.map((r) => r.page.length));
console.log(`${'page'.padEnd(width)}  files  inline KB  total KB`);
for (const r of rows.sort((a, b) => b.total - a.total)) {
  const flag = r.over ? '  ✗ OVER BUDGET' : '';
  console.log(
    `${r.page.padEnd(width)}  ${String(r.files).padStart(5)}  ${kb(r.inline).padStart(9)}  ${kb(r.total).padStart(8)}${flag}`,
  );
  for (const u of r.thirdParty)
    console.log(`${' '.repeat(width)}  ✗ third-party script on first paint: ${u}`);
}
const worst = rows.reduce((m, r) => Math.max(m, r.total), 0);
console.log(
  `\nTotal JS: largest page ${kb(worst)} KB gzipped · all built JS ${kb(allJsGz)} KB gzipped (${allJs.length} files)`,
);

if (failed) {
  console.error('\n✗ Budget check failed.');
  process.exit(1);
}
console.log('\n✓ Budget check passed.');
