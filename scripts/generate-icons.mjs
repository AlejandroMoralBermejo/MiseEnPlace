// Regenerates the app icons from the logo: node scripts/generate-icons.mjs
import { mkdirSync } from 'node:fs';
import sharp from 'sharp';

// The tiles stay inside the central 80% so Android can crop the icon to any shape.
const svg = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 512 512">
  <rect width="512" height="512" fill="#ffffff"/>
  <rect x="112" y="112" width="130" height="130" rx="28" fill="#7381a0"/>
  <rect x="270" y="112" width="130" height="130" rx="28" fill="#7381a0"/>
  <rect x="112" y="270" width="130" height="130" rx="28" fill="#7381a0"/>
  <rect x="270" y="270" width="130" height="130" rx="28" fill="#2747d8"/>
</svg>`);

mkdirSync('public/icons', { recursive: true });

for (const [size, file] of [
  [192, 'public/icons/icon-192.png'],
  [512, 'public/icons/icon-512.png'],
  [180, 'src/app/apple-icon.png'],
]) {
  await sharp(svg, { density: 300 }).resize(size, size).png().toFile(file);
}

// Android draws the notification badge from the alpha channel alone: the tiles, with no background.
const badge = Buffer.from(svg.toString().replace(/<rect width="512"[^>]*\/>/, '').replace(/#[0-9a-f]{6}/g, '#ffffff'));
await sharp(badge, { density: 300 }).resize(96, 96).png().toFile('public/icons/badge-96.png');
