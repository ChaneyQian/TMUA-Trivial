// 生成卡面封面的移动端轻量化变体（640w / 960w），将手机端 3× DPR 下的单张解码显存从 ~6.3 MiB 压至 ~1.04 MiB。
// 用法：node scripts/build-cards.mjs（源图位于 public/cards/{classic,grill,trivial,board}.jpg）

import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);
const sharp = require('sharp');

const CARDS_DIR = path.resolve('public/cards');
const SOURCES = ['classic.jpg', 'grill.jpg', 'trivial.jpg', 'board.jpg'];
const WIDTHS = [
  { width: 640, quality: 84 },
  { width: 960, quality: 86 },
];

for (const file of SOURCES) {
  const input = path.join(CARDS_DIR, file);
  if (!fs.existsSync(input)) {
    throw new Error(`Missing source cover: ${input}`);
  }
  const stem = file.replace(/\.jpg$/i, '');
  for (const { width, quality } of WIDTHS) {
    const out = path.join(CARDS_DIR, `${stem}-${width}.jpg`);
    await sharp(input)
      .resize({ width, withoutEnlargement: true })
      .jpeg({ quality, mozjpeg: true, progressive: true })
      .toFile(out);
    const stat = fs.statSync(out);
    console.log(`[build-cards] ${path.basename(out)} -> ${(stat.size / 1024).toFixed(1)} KB`);
  }
}
