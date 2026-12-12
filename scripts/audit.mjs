#!/usr/bin/env node
/**
 * Quality audits against a running site (normally the built Worker: `pnpm build && pnpm preview`).
 *
 *   pnpm audit:a11y         axe-core (WCAG 2.2 A/AA rules) on every sitemap page + the 404 page,
 *                           light and dark theme, phone and desktop width. Exit 1 on any violation.
 *   pnpm audit:lighthouse   Lighthouse mobile on the home page, /work and the newest blog post,
 *                           median of 3 runs. Prints a table; exit 1 below 95/100/100/100.
 *                           The CPU slowdown is matched to this computer's speed using Lighthouse's own
 *                           table (docs/throttling.md): 4× assumes a fast desktop and over-throttles a slow
 *                           laptop (minimum 2×). Force a value with --cpu 4. The real check is PageSpeed Insights on the
 *                           live site (docs/launch-checklist.md).
 *
 * Options: --base http://127.0.0.1:4322 (default). Set CHROME_PATH to use a specific browser.
 * Uses the Chrome or Edge already installed; nothing is downloaded.
 */
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { createRequire } from 'node:module';
import { pathToFileURL } from 'node:url';

const require = createRequire(import.meta.url);
const mode = process.argv[2];
const baseArg = process.argv.indexOf('--base');
const BASE = (baseArg > -1 ? process.argv[baseArg + 1] : 'http://127.0.0.1:4322').replace(/\/$/, '');
const cpuArg = process.argv.indexOf('--cpu');
const FORCED_CPU = cpuArg > -1 ? Number(process.argv[cpuArg + 1]) : null;

const chromePath = [
  process.env.CHROME_PATH,
  'C:/Program Files/Google/Chrome/Application/chrome.exe',
  'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe',
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/usr/bin/google-chrome',
  '/usr/bin/chromium',
].find((p) => p && existsSync(p));
if (!chromePath) fail('No Chrome or Edge found. Set CHROME_PATH.');

function fail(msg) {
  console.error(msg);
  process.exit(1);
}

/** Page paths from the live sitemap, so the audit always covers every public page. */
async function sitePaths() {
  const res = await fetch(`${BASE}/sitemap.xml`).catch(() => null);
  if (!res?.ok) fail(`Can't reach ${BASE}/sitemap.xml. Start the site first (pnpm build && pnpm preview).`);
  const xml = await res.text();
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
}

async function a11y() {
  const puppeteer = (await import('puppeteer-core')).default;
  const axeSource = readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
  const paths = [...(await sitePaths()), '/this-page-does-not-exist'];
  const browser = await puppeteer.launch({ executablePath: chromePath, headless: true });
  const views = [
    { name: 'phone', width: 390, height: 844, isMobile: true, hasTouch: true },
    { name: 'desktop', width: 1280, height: 900 },
  ];
  let total = 0;
  try {
    for (const path of paths) {
      for (const theme of ['light', 'dark']) {
        for (const view of views) {
          const page = await browser.newPage();
          // The site's CSP (rightly) blocks injected inline scripts; let the audit inject axe anyway.
          await page.setBypassCSP(true);
          await page.setViewport({ ...view, deviceScaleFactor: 1 });
          await page.emulateMediaFeatures([{ name: 'prefers-reduced-motion', value: 'reduce' }]);
          await page.evaluateOnNewDocument((t) => localStorage.setItem('theme', t), theme);
          await page.goto(BASE + path, { waitUntil: 'networkidle0' });
          await page.evaluate(() => document.getAnimations().forEach((a) => a.finish()));
          await page.addScriptTag({ content: axeSource });
          const result = await page.evaluate(() =>
            // eslint-disable-next-line no-undef
            axe.run(document, {
              runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa', 'best-practice'] },
            }),
          );
          await page.close();
          for (const v of result.violations) {
            total += v.nodes.length;
            console.log(`\n✗ ${path} [${theme}, ${view.name}] ${v.id} (${v.impact}): ${v.help}`);
            for (const n of v.nodes.slice(0, 5)) {
              console.log(`    ${n.target.join(' ')}\n      ${n.failureSummary.split('\n').slice(1, 3).join(' ').trim()}`);
            }
            if (v.nodes.length > 5) console.log(`    …and ${v.nodes.length - 5} more`);
          }
        }
      }
    }
  } finally {
    await browser.close();
  }
  const runs = paths.length * 4;
  if (total) fail(`\naxe: ${total} problem(s) across ${paths.length} pages (${runs} checks).`);
  console.log(`✓ axe: no violations on ${paths.length} pages × 2 themes × 2 widths (${runs} checks).`);
}

async function lighthouse() {
  const { default: lh } = await import('lighthouse');
  // chrome-launcher is Lighthouse's own dependency; load it from there rather than adding another package.
  const lhRequire = createRequire(realpathSync('node_modules/lighthouse/package.json'));
  const chromeLauncher = await import(pathToFileURL(lhRequire.resolve('chrome-launcher')).href);
  const paths = await sitePaths();
  const post = paths.find((p) => /^\/blog\/(?!tag\/)[^/]+$/.test(p));
  const targets = ['/', '/work', post].filter(Boolean);
  const cats = ['performance', 'accessibility', 'best-practices', 'seo'];
  const goal = { performance: 95, accessibility: 100, 'best-practices': 100, seo: 100 };
  const chrome = await chromeLauncher.launch({ chromePath, chromeFlags: ['--headless=new'] });
  const rows = [];
  let cpu = FORCED_CPU;
  let benchmark = null;
  try {
    if (cpu === null) {
      // Lighthouse's recommended multiplier by host benchmark: ≥1500 → 4×, 1000–1500 → 2×, below → 1×.
      // We never go below 2×: the benchmark drops when the computer is busy, and a busy computer must not
      // make the scores look better.
      const { lhr } = await lh(BASE + '/', { port: chrome.port, output: 'json', onlyCategories: ['performance'], logLevel: 'error' });
      benchmark = Math.round(lhr.environment.benchmarkIndex);
      cpu = benchmark >= 1500 ? 4 : 2;
    }
    const config = {
      extends: 'lighthouse:default',
      settings: {
        // Lighthouse's default mobile network (slow 4G); only the CPU multiplier changes.
        throttling: {
          rttMs: 150,
          throughputKbps: 1638.4,
          requestLatencyMs: 562.5,
          downloadThroughputKbps: 1474.56,
          uploadThroughputKbps: 675,
          cpuSlowdownMultiplier: cpu,
        },
      },
    };
    for (const path of targets) {
      const runs = [];
      for (let i = 0; i < 3; i++) {
        const { lhr } = await lh(BASE + path, { port: chrome.port, output: 'json', onlyCategories: cats, logLevel: 'error' }, config);
        runs.push(lhr);
      }
      runs.sort((a, b) => a.categories.performance.score - b.categories.performance.score);
      const lhr = runs[1];
      const m = (id) => lhr.audits[id]?.displayValue ?? '–';
      rows.push({
        path,
        scores: Object.fromEntries(cats.map((c) => [c, Math.round(lhr.categories[c].score * 100)])),
        lcp: m('largest-contentful-paint'),
        cls: m('cumulative-layout-shift'),
        tbt: m('total-blocking-time'),
        failing: cats.flatMap((c) =>
          lhr.categories[c].auditRefs
            .filter((r) => r.weight > 0 && lhr.audits[r.id].score !== null && lhr.audits[r.id].score < 1)
            .map((r) => `${c}: ${lhr.audits[r.id].title}`),
        ),
      });
    }
  } finally {
    await chrome.kill();
  }
  console.log(`\nLighthouse mobile, slow 4G, CPU ${cpu}× slower${benchmark ? ` (this computer's benchmark: ${benchmark})` : ' (forced)'}`);
  console.log('\n| Page | Performance | Accessibility | Best practices | SEO | LCP | CLS | TBT |');
  console.log('| --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const r of rows) {
    const s = r.scores;
    console.log(`| ${r.path} | ${s.performance} | ${s.accessibility} | ${s['best-practices']} | ${s.seo} | ${r.lcp} | ${r.cls} | ${r.tbt} |`);
  }
  const below = rows.filter((r) => cats.some((c) => r.scores[c] < goal[c]));
  for (const r of rows) if (r.failing.length) console.log(`\n${r.path} – audits not fully passing:\n  ${r.failing.join('\n  ')}`);
  if (below.length) fail(`\nBelow 95/100/100/100 on: ${below.map((r) => r.path).join(', ')}`);
  console.log('\n✓ Lighthouse mobile: all pages at or above 95/100/100/100 (median of 3 runs).');
}

if (mode === 'a11y') await a11y();
else if (mode === 'lighthouse') await lighthouse();
else fail('Usage: node scripts/audit.mjs a11y|lighthouse [--base URL]');
