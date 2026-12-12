#!/usr/bin/env node
/**
 * Generates every brand file from src/brand/mark.ts and the self-hosted fonts.
 * Text is converted to outlines, so the files look the same everywhere (no font needed).
 *
 *   pnpm brand
 *
 * Writes:
 *   public/favicon.svg            mark, switches colours with the browser's light/dark setting
 *   public/apple-touch-icon.png   180×180, full-bleed (iOS rounds the corners)
 *   public/og-default.png         1200×630 social preview (from src/brand/og-template.svg)
 *   public/brand/*.svg            mark, lockup and mono versions for documents and partners
 *   src/brand/og-template.svg     editable source of the OG image
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import opentype from 'opentype.js';
import sharp from 'sharp';
import {
  GLYPH_BOTTOM,
  GLYPH_TOP,
  KNOCKOUT_PATH,
  K_PATH,
  MARK_RADIUS,
  MARK_SIZE,
  P_PATH,
} from '../src/brand/mark.ts';

// ---- Content for the OG image. Update OG_TITLE when the hero headline changes, then rerun. ----
const OG_TITLE = 'Software that removes the boring part of your business.';
const OG_FOOTER = 'Web apps · Mobile apps · Automation · Contract development';
const OG_REGION = 'India & worldwide';

const C = {
  bg: '#FAF9F6',
  ink: '#141413',
  muted: '#6B6B66',
  hairline: '#E5E3DD',
  accent: '#C2410C',
  darkBg: '#111110',
  darkInk: '#F2F1EC',
};

const require = createRequire(import.meta.url);
const loadFont = (pkg, file) => {
  const buf = readFileSync(require.resolve(`${pkg}/files/${file}`));
  return opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
};
const serif = loadFont('@fontsource/instrument-serif', 'instrument-serif-latin-400-normal.woff');
const sans = loadFont('@fontsource/inter', 'inter-latin-400-normal.woff');

const capHeight = (font) => (font.tables.os2?.sCapHeight || font.unitsPerEm * 0.7) / font.unitsPerEm;
// Glyph-by-glyph layout with kerning. (opentype.js's text shaper crashes on Inter's ccmp table,
// and these strings need no ligatures.)
function layout(font, text, size) {
  const scale = size / font.unitsPerEm;
  const glyphs = [...text].map((ch) => font.charToGlyph(ch));
  const items = [];
  let x = 0;
  glyphs.forEach((g, i) => {
    if (i > 0) x += font.getKerningValue(glyphs[i - 1], g) * scale;
    items.push({ g, x });
    x += g.advanceWidth * scale;
  });
  return { items, width: x };
}
const textPath = (font, text, x, baseline, size) =>
  layout(font, text, size)
    .items.map(({ g, x: dx }) => g.getPath(x + dx, baseline, size).toPathData(2))
    .join(' ');
const textWidth = (font, text, size) => layout(font, text, size).width;

/** Greedy word wrap by measured width. */
function wrap(font, text, size, maxWidth) {
  const lines = [];
  let line = '';
  for (const word of text.split(' ')) {
    const next = line ? `${line} ${word}` : word;
    if (line && textWidth(font, next, size) > maxWidth) {
      lines.push(line);
      line = word;
    } else line = next;
  }
  if (line) lines.push(line);
  return lines;
}

const svg = (w, h, body, extra = '') =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"${extra}>${body}</svg>\n`;

/** Mark at (x, y) scaled to `size` px. */
const markGroup = (x, y, size, tile, letters, radius = MARK_RADIUS) =>
  `<g transform="translate(${x} ${y}) scale(${size / MARK_SIZE})">` +
  `<rect width="${MARK_SIZE}" height="${MARK_SIZE}" rx="${radius}" fill="${tile}"/>` +
  `<path d="${P_PATH}" fill="${letters}"/><path d="${K_PATH}" fill="${letters}"/></g>`;

const knockoutGroup = (x, y, size, colour) =>
  `<g transform="translate(${x} ${y}) scale(${size / MARK_SIZE})"><path d="${KNOCKOUT_PATH}" fill="${colour}" fill-rule="evenodd"/></g>`;

/**
 * Lockup: mark + wordmark, wordmark cap height = mark letter height, baselines aligned.
 * Returns { width, height, body } for a mark of `size` px at the origin.
 */
function lockup(size, { tile, letters, word, mono = false }) {
  const s = size / MARK_SIZE;
  const letterH = (GLYPH_BOTTOM - GLYPH_TOP) * s;
  const fontSize = letterH / capHeight(serif);
  const gap = size * 0.3;
  const baseline = GLYPH_BOTTOM * s;
  const x = size + gap;
  const width = Math.ceil(x + textWidth(serif, 'PK Solutions', fontSize));
  const mark = mono ? knockoutGroup(0, 0, size, word) : markGroup(0, 0, size, tile, letters);
  return {
    width,
    height: size,
    body: `${mark}<path d="${textPath(serif, 'PK Solutions', x, baseline, fontSize)}" fill="${word}"/>`,
  };
}

mkdirSync('public/brand', { recursive: true });
const written = [];
const write = (file, content) => {
  writeFileSync(file, content);
  written.push(file);
};

// ---- Favicon: ink tile in light browsers, paper tile in dark ones. ----
write(
  'public/favicon.svg',
  svg(
    MARK_SIZE,
    MARK_SIZE,
    `<style>.t{fill:${C.ink}}.l{fill:${C.bg}}@media (prefers-color-scheme:dark){.t{fill:${C.darkInk}}.l{fill:${C.darkBg}}}</style>` +
      `<rect class="t" width="${MARK_SIZE}" height="${MARK_SIZE}" rx="${MARK_RADIUS}"/>` +
      `<path class="l" d="${P_PATH}"/><path class="l" d="${K_PATH}"/>`,
  ),
);

// ---- Logo files ----
write('public/brand/pk-mark.svg', svg(MARK_SIZE, MARK_SIZE, markGroup(0, 0, MARK_SIZE, C.ink, C.bg)));
write(
  'public/brand/pk-mark-dark-bg.svg',
  svg(MARK_SIZE, MARK_SIZE, markGroup(0, 0, MARK_SIZE, C.darkInk, C.darkBg)),
);
write('public/brand/pk-mark-mono.svg', svg(MARK_SIZE, MARK_SIZE, knockoutGroup(0, 0, MARK_SIZE, '#000')));
for (const [name, opts] of [
  ['pk-lockup', { tile: C.ink, letters: C.bg, word: C.ink }],
  ['pk-lockup-dark-bg', { tile: C.darkInk, letters: C.darkBg, word: C.darkInk }],
  ['pk-lockup-mono', { word: '#000', mono: true }],
]) {
  const l = lockup(96, opts);
  write(`public/brand/${name}.svg`, svg(l.width, l.height, l.body));
}

// ---- Apple touch icon: full bleed, iOS adds the rounding. Letters scaled to sit in the safe area. ----
const apple = svg(180, 180, markGroup(0, 0, 180, C.ink, C.bg, 0));
await sharp(Buffer.from(apple)).png().toFile('public/apple-touch-icon.png');
written.push('public/apple-touch-icon.png');

// ---- OG image, 1200×630 ----
const W = 1200;
const H = 630;
const M = 80;
const head = lockup(56, { tile: C.ink, letters: C.bg, word: C.ink });
const titleSize = 84;
const lines = wrap(serif, OG_TITLE, titleSize, W - M * 2 - 80);
const leading = titleSize * 1.06;
const titleTop = 250;
const title = lines.map((line, i) => textPath(serif, line, M, titleTop + i * leading, titleSize)).join(' ');
const footSize = 24;
const footBase = H - 64;
const regionX = W - M - textWidth(sans, OG_REGION, footSize);
const og = svg(
  W,
  H,
  `<rect width="${W}" height="${H}" fill="${C.bg}"/>` +
    `<g transform="translate(${M} 64)">${head.body}</g>` +
    `<path d="${title}" fill="${C.ink}"/>` +
    `<rect x="${M}" y="${footBase - 48}" width="${W - M * 2}" height="1" fill="${C.hairline}"/>` +
    `<path d="${textPath(sans, OG_FOOTER, M, footBase, footSize)}" fill="${C.muted}"/>` +
    `<path d="${textPath(sans, OG_REGION, regionX, footBase, footSize)}" fill="${C.accent}"/>`,
);
write('src/brand/og-template.svg', og);
await sharp(Buffer.from(og)).png({ compressionLevel: 9 }).toFile('public/og-default.png');
written.push('public/og-default.png');

console.log(`Brand files written:\n  ${written.join('\n  ')}`);
if (lines.length > 3) console.warn(`! OG title wraps to ${lines.length} lines; shorten it.`);
