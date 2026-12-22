// Makes the app icon PNG files from assets/icon.svg with sharp.
// Existing PNG files are kept, so a custom icon is never overwritten.
// Use --force to write them again from the SVG.
//
// Usage: node scripts/make-icon.js [--force]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const assets = path.join(root, 'assets');
const force = process.argv.includes('--force');
const svg = readFileSync(path.join(assets, 'icon.svg'), 'utf8');

// Full icon (rounded square, dark background).
const iconOnly = svg;
// Android adaptive icon: background is a solid color, foreground has padding.
const foreground = svg
  .replace(/<rect width="1024" height="1024"[^>]*\/>/, '')
  .replace('<g transform="rotate(-8 512 512)">', '<g transform="translate(512 512) scale(0.72) translate(-512 -512) rotate(-8 512 512)">');
const background =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="#0b0c0f"/></svg>';

mkdirSync(assets, { recursive: true });

async function write(name, source) {
  const target = path.join(assets, name);
  if (existsSync(target) && !force) {
    console.log(`Keep existing assets/${name}`);
    return;
  }
  const png = await sharp(Buffer.from(source)).resize(1024, 1024).png().toBuffer();
  writeFileSync(target, png);
  console.log(`Wrote assets/${name}`);
}

await write('icon-only.png', iconOnly);
await write('icon-foreground.png', foreground);
await write('icon-background.png', background);
