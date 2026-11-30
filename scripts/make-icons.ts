/**
 * Generates the favicon + PWA icons from a single SVG brand mark.
 * Usage: npm run icons
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';

const root = path.resolve(import.meta.dirname, '..');
const publicDir = path.join(root, 'public');
const iconDir = path.join(publicDir, 'icons');

const defs = `
  <defs>
    <radialGradient id="core" cx="38%" cy="35%" r="70%">
      <stop offset="0" stop-color="#bbf7d0"/>
      <stop offset="0.45" stop-color="#4ade80"/>
      <stop offset="1" stop-color="#0f766e"/>
    </radialGradient>
    <linearGradient id="ring" x1="0" y1="0" x2="1" y2="1">
      <stop offset="0" stop-color="#22d3ee"/>
      <stop offset="1" stop-color="#fbbf24"/>
    </linearGradient>
    <radialGradient id="bg" cx="50%" cy="40%" r="75%">
      <stop offset="0" stop-color="#0d2238"/>
      <stop offset="1" stop-color="#05070d"/>
    </radialGradient>
  </defs>`;

const mark = `
  <ellipse cx="32" cy="32" rx="28" ry="11" fill="none" stroke="url(#ring)" stroke-width="3" transform="rotate(-28 32 32)" opacity="0.9"/>
  <circle cx="32" cy="32" r="14" fill="url(#core)"/>
  <path d="M32 21c5 2 7.5 6 7 11-4.5 0-8-3-7-11z" fill="#052e16" opacity="0.35"/>
  <circle cx="54" cy="19" r="4" fill="#fbbf24"/>
  <circle cx="11" cy="45" r="2.6" fill="#22d3ee"/>`;

/** Transparent favicon (scales cleanly in browser tabs). */
const favicon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${defs}${mark}
</svg>
`;

/** App icon on a dark tile; `inset` shrinks the mark for maskable safe zones. */
function tile(inset: number, rounded: boolean): string {
  const scale = (64 - inset * 2) / 64;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">${defs}
  <rect width="64" height="64" rx="${rounded ? 14 : 0}" fill="url(#bg)"/>
  <g transform="translate(${inset} ${inset}) scale(${scale})">${mark}</g>
</svg>`;
}

async function png(svg: string, size: number, file: string) {
  await sharp(Buffer.from(svg), { density: 72 * (size / 64) * 1.5 })
    .resize(size, size)
    .png({ compressionLevel: 9 })
    .toFile(path.join(iconDir, file));
  console.log(`  icons/${file} (${size}×${size})`);
}

await mkdir(iconDir, { recursive: true });
await writeFile(path.join(publicDir, 'favicon.svg'), favicon);
console.log('  favicon.svg');
await png(tile(6, true), 192, 'icon-192.png');
await png(tile(6, true), 512, 'icon-512.png');
await png(tile(13, false), 512, 'icon-maskable-512.png');
await png(tile(8, false), 180, 'apple-touch-icon.png');
console.log('Icons ready.');
