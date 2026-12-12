#!/usr/bin/env node
/**
 * Generates every brand file from src/brand/mark.ts and the self-hosted fonts.
 * Text is converted to outlines, so the files look the same everywhere (no font needed).
 *
 *   pnpm brand
 *
 * Writes:
 *   public/favicon.svg            the mark (same tile in light and dark browsers)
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
  GRADIENT,
  K_PATH,
  LETTERS_TRANSFORM,
  MARK_RADIUS,
  MARK_SIZE,
  P_PATH,
  SPARKLE_PATH,
  SWOOSH_PATH,
  SWOOSH_GAP,
  SWOOSH_WIDTH,
  TILE_PATH,
} from '../src/brand/mark.ts';

// ---- Content for the OG image. Update OG_TITLE when the hero headline changes, then rerun. ----
const OG_TITLE = 'Smart solutions to create, manage and grow your business.';
const OG_FOOTER = 'Software · Business tools · Design & cards · AI marketing';
const OG_REGION = 'India & worldwide';

const C = {
  bg: '#FBFAFE',
  ink: '#1B1633',
  muted: '#5B5670',
  hairline: '#E7E2F6',
  accent: '#6E4BE8',
  lilac: '#C9B8FF',
  blush: '#FFD6EA',
  sky: '#DCEBFF',
  darkInk: '#F3F0FF',
};

const require = createRequire(import.meta.url);
const loadFont = (pkg, file) => {
  const buf = readFileSync(require.resolve(`${pkg}/files/${file}`));
  return opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
};
const display = loadFont('@fontsource/poppins', 'poppins-latin-600-normal.woff');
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

const svg = (w, h, body) =>
  `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${body}</svg>\n`;

const gradientDef = (id) =>
  `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="0" y1="0" x2="${MARK_SIZE}" y2="${MARK_SIZE}">` +
  GRADIENT.map((s) => `<stop offset="${s.offset}" stop-color="${s.colour}"/>`).join('') +
  `</linearGradient>`;

/** The full-colour mark drawn in its own 48 grid. */
const markBody = (id, radius = MARK_RADIUS) =>
  `<defs>${gradientDef(id)}</defs>` +
  `<rect width="${MARK_SIZE}" height="${MARK_SIZE}" rx="${radius}" fill="url(#${id})"/>` +
  `<g transform="${LETTERS_TRANSFORM}" fill="#fff"><path d="${P_PATH}"/><path d="${K_PATH}"/></g>` +
  `<path d="${SWOOSH_PATH}" fill="none" stroke="url(#${id})" stroke-width="${SWOOSH_GAP}" stroke-linecap="round"/>` +
  `<path d="${SWOOSH_PATH}" fill="none" stroke="#fff" stroke-opacity="0.85" stroke-width="${SWOOSH_WIDTH}" stroke-linecap="round"/>` +
  `<path d="${SPARKLE_PATH}" fill="#fff"/>`;

/** One-colour mark: outlined tile, solid letters. */
const monoBody = (colour) =>
  `<path d="${TILE_PATH}" fill="none" stroke="${colour}" stroke-width="2.5"/>` +
  `<g transform="${LETTERS_TRANSFORM}" fill="${colour}"><path d="${P_PATH}"/><path d="${K_PATH}"/></g>` +
  `<path d="${SWOOSH_PATH}" fill="none" stroke="${colour}" stroke-width="${SWOOSH_WIDTH}" stroke-linecap="round"/>` +
  `<path d="${SPARKLE_PATH}" fill="${colour}"/>`;

const at = (x, y, size, body) => `<g transform="translate(${x} ${y}) scale(${size / MARK_SIZE})">${body}</g>`;

/** Lockup: mark + "PK Solutions" in Poppins 600, centred on the mark (as on the site). */
function lockup(size, { word, mono = false, id = 'g' }) {
  const fontSize = size * 0.56;
  const gap = size * 0.32;
  const capH = capHeight(display) * fontSize;
  const baseline = size / 2 + capH / 2;
  const x = size + gap;
  const width = Math.ceil(x + textWidth(display, 'PK Solutions', fontSize));
  const mark = at(0, 0, size, mono ? monoBody(word) : markBody(id));
  return {
    width,
    height: size,
    body: `${mark}<path d="${textPath(display, 'PK Solutions', x, baseline, fontSize)}" fill="${word}"/>`,
  };
}

mkdirSync('public/brand', { recursive: true });
const written = [];
const write = (file, content) => {
  writeFileSync(file, content);
  written.push(file);
};

// ---- Favicon: the full-colour mark (the violet tile reads in light and dark browser chrome). ----
write('public/favicon.svg', svg(MARK_SIZE, MARK_SIZE, markBody('g')));

// ---- Logo files ----
write('public/brand/pk-mark.svg', svg(MARK_SIZE, MARK_SIZE, markBody('g')));
write('public/brand/pk-mark-mono.svg', svg(MARK_SIZE, MARK_SIZE, monoBody('#000')));
write('public/brand/pk-mark-mono-white.svg', svg(MARK_SIZE, MARK_SIZE, monoBody('#fff')));
for (const [name, opts] of [
  ['pk-lockup', { word: C.ink }],
  ['pk-lockup-dark-bg', { word: C.darkInk }],
  ['pk-lockup-mono', { word: '#000', mono: true }],
]) {
  const l = lockup(96, opts);
  write(`public/brand/${name}.svg`, svg(l.width, l.height, l.body));
}

// ---- Apple touch icon: full bleed, iOS adds the rounding. ----
const apple = svg(180, 180, at(0, 0, 180, markBody('g', 0)));
await sharp(Buffer.from(apple)).png().toFile('public/apple-touch-icon.png');
written.push('public/apple-touch-icon.png');

// ---- OG image, 1200×630: off-white with soft pastel glows, lockup, headline, footer line. ----
const W = 1200;
const H = 630;
const M = 80;
const head = lockup(64, { word: C.ink });
const titleSize = 64;
const lines = wrap(display, OG_TITLE, titleSize, W - M * 2 - 160);
const leading = titleSize * 1.15;
const titleTop = 270;
const title = lines.map((line, i) => textPath(display, line, M, titleTop + i * leading, titleSize)).join(' ');
const footSize = 24;
const footBase = H - 64;
const regionX = W - M - textWidth(sans, OG_REGION, footSize);
const glow = (id, colour) =>
  `<radialGradient id="${id}"><stop offset="0" stop-color="${colour}" stop-opacity="0.85"/><stop offset="1" stop-color="${colour}" stop-opacity="0"/></radialGradient>`;
const og = svg(
  W,
  H,
  `<defs>${glow('gl', C.lilac)}${glow('gb', C.blush)}${glow('gs', C.sky)}</defs>` +
    `<rect width="${W}" height="${H}" fill="${C.bg}"/>` +
    `<ellipse cx="1010" cy="150" rx="420" ry="300" fill="url(#gl)"/>` +
    `<ellipse cx="1150" cy="560" rx="360" ry="240" fill="url(#gs)"/>` +
    `<ellipse cx="760" cy="600" rx="320" ry="200" fill="url(#gb)"/>` +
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
