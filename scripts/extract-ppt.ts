/**
 * Extracts the source deck (FOOD_VIT_MIN_PPT_V5.pptx) into reviewable JSON and
 * optimised food images.
 *
 *   npm run extract-ppt -- --ppt "C:/path/FOOD_VIT_MIN_PPT_V5.pptx"
 *
 * Outputs
 *   data-src/ppt/deck.json            raw + structured slide content (traceability)
 *   public/assets/foods/<id>-<w>.webp smart-cropped square images per curated food
 *   data-src/ppt/image-manifest.json  food id -> source media, slide, dominant colour
 *
 * The app never reads the pptx at runtime; `npm run build-data` works from the
 * committed outputs, so the deck is only needed when it changes.
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import sharp from 'sharp';
import { readPptx } from './lib/pptx.ts';
import { accentColor } from './lib/color.ts';
import {
  cleanParagraphs,
  parseDecodedFoods,
  parseTileBoards,
  parseWellnessBoards,
  sectionOf,
} from './lib/interpret.ts';
import { FOOD_SEEDS } from '../data-src/curation/foods.ts';
import { LIMIT_SEEDS } from '../data-src/curation/limits.ts';

export const IMAGE_SIZES = [192, 384, 768] as const;

const { values } = parseArgs({
  options: {
    ppt: { type: 'string' },
    'skip-images': { type: 'boolean', default: false },
  },
});

const root = resolve(import.meta.dirname, '..');
const pptPath = resolve(
  values.ppt ?? process.env.PPT_PATH ?? resolve(root, 'source/FOOD_VIT_MIN_PPT_V5.pptx'),
);

if (!existsSync(pptPath)) {
  console.error(`Deck not found: ${pptPath}\nPass --ppt <path> or set PPT_PATH.`);
  process.exit(1);
}

const { slides, media } = await readPptx(await readFile(pptPath));
const decodedFoods = parseDecodedFoods(slides);
const deck = {
  source: {
    file: 'FOOD_VIT_MIN_PPT_V5.pptx',
    slideCount: slides.length,
    extractedAt: new Date().toISOString().slice(0, 10),
  },
  slides: slides.map((s) => ({
    n: s.n,
    section: sectionOf(s),
    paragraphs: cleanParagraphs(s),
    images: s.images,
  })),
  decodedFoods,
  wellnessBoards: parseWellnessBoards(slides),
  tileBoards: parseTileBoards(slides),
};

const deckPath = resolve(root, 'data-src/ppt/deck.json');
await mkdir(dirname(deckPath), { recursive: true });
await writeFile(deckPath, JSON.stringify(deck, null, 1) + '\n');
console.log(
  `deck.json: ${slides.length} slides, ${decodedFoods.length} decoded foods, ` +
    `${deck.wellnessBoards.length} wellness boards, ${deck.tileBoards.length} tile boards`,
);

if (values['skip-images']) process.exit(0);

const outDir = resolve(root, 'public/assets/foods');
await mkdir(outDir, { recursive: true });

type ManifestEntry = { media: string; slide: number | null; color: string; sizes: number[] };
const manifest: Record<string, ManifestEntry> = {};
const decodedBySlide = new Map(decodedFoods.map((f) => [f.slide, f]));
const slideOfMedia = new Map<string, number>();
for (const s of slides) for (const img of s.images) if (!slideOfMedia.has(img)) slideOfMedia.set(img, s.n);

const targets = [
  ...FOOD_SEEDS.map((f) => ({
    id: f.id,
    media: f.decodedSlide ? decodedBySlide.get(f.decodedSlide)?.image ?? f.tileImage : f.tileImage,
    slide: f.decodedSlide ?? null,
    art: f.art,
  })),
  ...LIMIT_SEEDS.map((l) => ({ id: l.id, media: l.tileImage, slide: null, art: undefined })),
];

/** Illustration for items the deck has no photo for (e.g. an ORS sachet). */
function artSvg(art: { label: string; from: string; to: string }): Buffer {
  return Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
  <defs>
    <radialGradient id="bg" cx="50%" cy="40%" r="75%"><stop offset="0" stop-color="${art.from}"/><stop offset="1" stop-color="${art.to}"/></radialGradient>
    <linearGradient id="pack" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#e0f2fe"/></linearGradient>
  </defs>
  <rect width="1024" height="1024" fill="url(#bg)"/>
  <circle cx="190" cy="210" r="70" fill="#ffffff" opacity="0.12"/>
  <circle cx="860" cy="820" r="110" fill="#ffffff" opacity="0.10"/>
  <g transform="rotate(-8 512 512)">
    <rect x="292" y="190" width="440" height="620" rx="46" fill="url(#pack)"/>
    <path d="M292 270 h440" stroke="${art.to}" stroke-width="10" stroke-dasharray="22 16" opacity="0.5"/>
    <text x="512" y="500" font-family="Segoe UI, Arial, sans-serif" font-size="150" font-weight="800" text-anchor="middle" fill="${art.to}">${art.label}</text>
    <path d="M512 560 c-40 60 -60 95 -60 125 a60 60 0 0 0 120 0 c0 -30 -20 -65 -60 -125z" fill="${art.from}"/>
  </g>
</svg>`);
}

let written = 0;
for (const t of targets) {
  let buffer: Buffer | null = null;
  if (t.media) {
    buffer = await media(t.media);
    if (!buffer) console.warn(`missing media ${t.media} for ${t.id}`);
  } else if (t.art) {
    buffer = await sharp(artSvg(t.art)).png().toBuffer();
  }
  if (!buffer) continue;
  const square = sharp(buffer).resize(1024, 1024, { fit: 'cover', position: sharp.strategy.attention });
  const squareBuffer = await square.toBuffer();
  for (const size of IMAGE_SIZES) {
    await sharp(squareBuffer)
      .resize(size, size)
      .webp({ quality: size > 400 ? 78 : 82, effort: 5 })
      .toFile(resolve(outDir, `${t.id}-${size}.webp`));
  }
  manifest[t.id] = {
    media: t.media ?? 'generated',
    slide: t.slide ?? (t.media ? slideOfMedia.get(t.media) : undefined) ?? null,
    color: await accentColor(squareBuffer),
    sizes: [...IMAGE_SIZES],
  };
  written++;
}

await writeFile(
  resolve(root, 'data-src/ppt/image-manifest.json'),
  JSON.stringify(manifest, null, 1) + '\n',
);
console.log(`images: ${written} foods x ${IMAGE_SIZES.length} sizes -> public/assets/foods`);
