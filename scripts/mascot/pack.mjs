/** Packs the layers from render.py into public/pk-bot.webp: 11 x 5 head angles, then body, body without arm, arm. */
import fs from 'node:fs';
import sharp from 'sharp';

const dir = process.argv[2];
const [W, H, BODY_H, CROP, COLS, ROWS] = [340, 345, 425, 270, 11, 5]; // every head angle fits in the top 270 rows
const layer = (name, height, rows = H) =>
  sharp(fs.readFileSync(`${dir}/${name}.rgba`), { raw: { width: W, height: rows, channels: 4 } })
    .extract({ left: 0, top: 0, width: W, height })
    .png()
    .toBuffer();
const parts = [];
for (let r = 0; r < ROWS; r++)
  for (let c = 0; c < COLS; c++) parts.push({ input: await layer(`head_${c}_${r}`, CROP), left: c * W, top: r * CROP });
for (const [i, name] of ['body', 'bodyless', 'arm'].entries()) parts.push({ input: await layer(name, BODY_H, BODY_H), left: i * W, top: ROWS * CROP });
const info = await sharp({ create: { width: COLS * W, height: ROWS * CROP + BODY_H, channels: 4, background: '#0000' } })
  .composite(parts)
  .webp({ quality: 78, alphaQuality: 90, effort: 6 })
  .toFile('public/pk-bot.webp');
console.log(info.width, info.height, Math.round(info.size / 1024) + ' KB');
