/**
 * Validates src/data/generated/dataset.json against the Zod schema and the
 * cross-entity integrity rules (unknown ids, missing images, concerns with no
 * foods…), plus a few product rules: alias collisions between concerns, and
 * every food appearing in at least one place. Exits 1 on any error.
 *
 *   npm run validate-data
 */
import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { checkIntegrity, datasetSchema } from '../src/data/schema.ts';
import { validateImage } from './lib/validate-image.ts';

const root = resolve(import.meta.dirname, '..');
const file = resolve(root, 'src/data/generated/dataset.json');
if (!existsSync(file)) {
  console.error('✖ dataset.json is missing — run `npm run build-data` first.');
  process.exit(1);
}

const parsed = datasetSchema.safeParse(JSON.parse(readFileSync(file, 'utf8')));
if (!parsed.success) {
  for (const issue of parsed.error.issues.slice(0, 40)) {
    console.error(`✖ ${issue.path.join('.')}: ${issue.message}`);
  }
  process.exit(1);
}
const data = parsed.data;
const errors = checkIntegrity(data, (p) => existsSync(resolve(root, 'public', p)));

const deck = JSON.parse(readFileSync(resolve(root, 'data-src/ppt/deck.json'), 'utf8')) as {
  source: { file: string; slideCount: number };
  slides: { n: number; images: string[] }[];
};
const manifest = JSON.parse(readFileSync(resolve(root, 'data-src/ppt/image-manifest.json'), 'utf8')) as
  Record<string, { media: string; slide: number | null; sizes: number[] }>;
if (deck.source.file !== data.meta.deck.file || deck.source.slideCount !== data.meta.deck.slides ||
    deck.slides.length !== data.meta.deck.slides) {
  errors.push({ path: 'meta.deck', message: 'runtime metadata disagrees with the extracted deck' });
}
let imagesChecked = 0;
const imageFiles = new Set<string>();
for (const item of [...data.foods, ...data.limits]) {
  if (!item.image) continue;
  const entry = manifest[item.id];
  const slide = deck.slides.find((s) => s.n === entry?.slide);
  if (!entry || (entry.media !== 'generated' && !slide?.images.includes(entry.media)) ||
      entry.sizes.join(',') !== item.image.sizes.join(',')) {
    errors.push({ path: `images.${item.id}`, message: 'image manifest does not match the source slide or runtime sizes' });
  }
  for (const size of item.image.sizes) {
    const file = `${item.image.base}-${size}.webp`;
    if (imageFiles.has(file)) continue;
    imageFiles.add(file);
    try {
      await validateImage(resolve(root, 'public', file), size);
      imagesChecked++;
    } catch (error) {
      errors.push({ path: file, message: error instanceof Error ? error.message : String(error) });
    }
  }
}

const warnings: string[] = [];
const norm = (s: string) => s.toLowerCase().normalize('NFKC').replace(/\s+/g, ' ').trim();
const aliasOwner = new Map<string, string>();
for (const c of data.concerns) {
  for (const alias of [c.name, ...c.aliases].map(norm)) {
    const owner = aliasOwner.get(alias);
    if (owner && owner !== c.id) warnings.push(`alias "${alias}" is shared by ${owner} and ${c.id}`);
    else aliasOwner.set(alias, c.id);
  }
}
const used = new Set([
  ...data.relationships.map((r) => r.foodId),
  ...data.nutrients.flatMap((n) => n.foodIds),
  ...data.diets.flatMap((d) => d.foodIds),
]);
for (const f of data.foods) if (!used.has(f.id)) warnings.push(`food ${f.id} is not linked to any concern, nutrient or diet`);
for (const m of data.medicines) {
  if (m.relatedConcernIds.length === 0) warnings.push(`medicine ${m.id} is not linked to a concern`);
}

// Measured composition must match the cached USDA extract it was built from.
const usda = JSON.parse(readFileSync(resolve(root, 'data-src/composition/usda-fdc.json'), 'utf8')) as {
  records: Record<string, { description: string }>;
};
const sourceById = new Map(data.sources.map((s) => [s.id, s]));
const foodNames = new Map<string, string>();
let measuredPairs = 0;
for (const f of data.foods) {
  const name = norm(f.name);
  const owner = foodNames.get(name);
  if (owner) errors.push({ path: `foods.${f.id}`, message: `name "${f.name}" is also used by ${owner}` });
  foodNames.set(name, f.id);
  const comp = f.composition;
  if (comp) {
    const record = usda.records[comp.recordId];
    if (!record || record.description !== comp.description || comp.sourceId !== `usda-fdc-${comp.recordId}`) {
      errors.push({ path: `foods.${f.id}.composition`, message: `does not match cached USDA record ${comp.recordId}` });
    }
    if (!sourceById.get(comp.sourceId)?.url?.includes(`/food-details/${comp.recordId}/`)) {
      errors.push({ path: `foods.${f.id}.composition`, message: 'source does not link to its FoodData Central record' });
    }
  }
  const pairs = f.nutrientEvidence.filter((e) => e.origin === 'composition');
  measuredPairs += pairs.length;
  if (pairs.length && comp?.match === 'proxy') {
    errors.push({ path: `foods.${f.id}`, message: 'a proxy composition record must not link nutrients' });
  }
}
for (const n of data.nutrients) {
  const measured = data.foods.filter((f) => f.nutrientEvidence.some((e) => e.nutrientId === n.id && e.origin === 'composition'));
  if (n.threshold && measured.length === 0) warnings.push(`nutrient ${n.id} has a threshold but no measured foods`);
  if (measured.length && !n.threshold) errors.push({ path: `nutrients.${n.id}`, message: 'measured links need a threshold' });
}

for (const w of warnings) console.warn(`⚠ ${w}`);
for (const e of errors) console.error(`✖ ${e.path}: ${e.message}`);
if (errors.length) process.exit(1);
console.log(
  `✔ dataset valid — ${data.foods.length} foods, ${data.concerns.length} concerns, ` +
    `${data.relationships.length} links, ${data.medicines.length} medicines, ${data.sources.length} sources` +
    `; ${data.nutrients.length} nutrients, ${data.foods.filter((f) => f.composition).length} foods with a USDA record, ` +
    `${measuredPairs} composition-backed food–nutrient pairs (including group tags)` +
    `; ${imagesChecked} WebP files decoded at their declared dimensions, image provenance checked` +
    (warnings.length ? ` (${warnings.length} warnings)` : ''),
);
