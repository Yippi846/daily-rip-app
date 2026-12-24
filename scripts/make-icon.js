// Makes the app icon files from assets/icon.svg with sharp:
// - assets/icon-only.png, icon-foreground.png, icon-background.png, icon.ico
//   (used by the Android/iOS projects and the Windows app)
// - app/icons/*.png (web favicon, PWA icons and Apple touch icon)
// Existing files are kept, so a custom icon is never overwritten.
// Use --force to write them again from the SVG.
//
// Usage: node scripts/make-icon.js [--force]

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const assets = path.join(root, 'assets');
const webIcons = path.join(root, 'app', 'icons');
const force = process.argv.includes('--force');
const svg = readFileSync(path.join(assets, 'icon.svg'), 'utf8');

const BACKGROUND = '#5b3df5';
// The first rect of the SVG is the rounded background. Native icons are full
// squares (the launcher or the OS adds the corners), so remove the rounding.
const iconOnly = svg.replace(/<rect width="1024" height="1024"[^>]*\/>/, `<rect width="1024" height="1024" fill="${BACKGROUND}"/>`);
const webIcon = svg;
// Maskable / adaptive icon: solid square background, art inside the safe zone.
const scaledSvg = (scale) =>
  svg
    .replace(/<rect width="1024" height="1024"[^>]*\/>/, `<rect width="1024" height="1024" fill="${BACKGROUND}"/>`)
    .replace('<g transform="rotate(-8 512 512)">', `<g transform="translate(512 512) scale(${scale}) translate(-512 -512) rotate(-8 512 512)">`);
const foreground = svg
  .replace(/<rect width="1024" height="1024"[^>]*\/>/, '')
  .replace('<g transform="rotate(-8 512 512)">', '<g transform="translate(512 512) scale(0.72) translate(-512 -512) rotate(-8 512 512)">');
const background = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024"><rect width="1024" height="1024" fill="${BACKGROUND}"/></svg>`;
const maskable = scaledSvg(0.8);
const appleTouch = scaledSvg(0.84);

mkdirSync(assets, { recursive: true });
mkdirSync(webIcons, { recursive: true });

async function render(source, size) {
  return sharp(Buffer.from(source)).resize(size, size).png().toBuffer();
}

async function write(dir, name, source, size = 1024) {
  const target = path.join(dir, name);
  if (existsSync(target) && !force) {
    console.log(`Keep existing ${path.relative(root, target)}`);
    return;
  }
  writeFileSync(target, await render(source, size));
  console.log(`Wrote ${path.relative(root, target)}`);
}

// Windows icon: one .ico file with PNG images for each size.
async function writeIco(name, source) {
  const target = path.join(assets, name);
  if (existsSync(target) && !force) {
    console.log(`Keep existing assets/${name}`);
    return;
  }
  const sizes = [16, 24, 32, 48, 64, 128, 256];
  const images = [];
  for (const size of sizes) images.push({ size, png: await render(source, size) });
  const header = Buffer.alloc(6 + 16 * images.length);
  header.writeUInt16LE(0, 0); // reserved
  header.writeUInt16LE(1, 2); // type: icon
  header.writeUInt16LE(images.length, 4);
  let offset = header.length;
  images.forEach(({ size, png }, i) => {
    const pos = 6 + 16 * i;
    header.writeUInt8(size === 256 ? 0 : size, pos); // width
    header.writeUInt8(size === 256 ? 0 : size, pos + 1); // height
    header.writeUInt8(0, pos + 2); // palette
    header.writeUInt8(0, pos + 3); // reserved
    header.writeUInt16LE(1, pos + 4); // colour planes
    header.writeUInt16LE(32, pos + 6); // bits per pixel
    header.writeUInt32LE(png.length, pos + 8); // image size
    header.writeUInt32LE(offset, pos + 12); // image offset
    offset += png.length;
  });
  writeFileSync(target, Buffer.concat([header, ...images.map((image) => image.png)]));
  console.log(`Wrote assets/${name}`);
}

await write(assets, 'icon-only.png', iconOnly);
await write(assets, 'icon-foreground.png', foreground);
await write(assets, 'icon-background.png', background);
await writeIco('icon.ico', iconOnly);

await write(webIcons, 'icon-192.png', webIcon, 192);
await write(webIcons, 'icon-512.png', webIcon, 512);
await write(webIcons, 'icon-maskable-512.png', maskable, 512);
await write(webIcons, 'apple-touch-icon.png', appleTouch, 180);
