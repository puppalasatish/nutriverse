/**
 * Extracts the USDA FoodData Central values the app needs into a small,
 * committed JSON file so `npm run build-data` never needs the 100+ MB archives.
 *
 *   npm run extract-composition
 *
 * Inputs   data-src/composition/raw/*.zip  (downloaded once, checksum-pinned; git-ignored)
 *          data-src/curation/composition.ts, data-src/curation/catalogFoods.ts
 * Output   data-src/composition/usda-fdc.json
 *
 * Both datasets are public domain (CC0 1.0) releases from USDA ARS.
 */
import { writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { LEGACY_COMPOSITION, USDA_NUTRIENTS } from '../data-src/curation/composition.ts';
import { CATALOG_SEEDS } from '../data-src/curation/catalogFoods.ts';
import { loadUsdaRecords, USDA_DATASETS } from './lib/usda.ts';
import type { CompositionFile } from './lib/composition.ts';

const root = resolve(import.meta.dirname, '..');
const ids = new Set([...Object.values(LEGACY_COMPOSITION).map((l) => l.fdcId), ...CATALOG_SEEDS.map((c) => c.fdcId)]);

const all = await loadUsdaRecords(resolve(root, 'data-src/composition/raw'));
const out: CompositionFile = {
  meta: {
    license: 'Public domain (CC0 1.0) — USDA Agricultural Research Service, FoodData Central',
    citation: 'U.S. Department of Agriculture, Agricultural Research Service. FoodData Central. fdc.nal.usda.gov.',
    datasets: USDA_DATASETS.map(({ id, title, release, url, sha256 }) => ({ id, title, release, url, sha256 })),
    nutrients: USDA_NUTRIENTS,
    basis: 'per 100 g of the food as described',
  },
  records: {},
};
const missing: number[] = [];
for (const id of [...ids].sort((a, b) => a - b)) {
  const r = all.get(id);
  if (!r) {
    missing.push(id);
    continue;
  }
  const values: Record<string, number> = {};
  for (const n of Object.keys(USDA_NUTRIENTS)) if (typeof r.nutrients[n] === 'number') values[n] = r.nutrients[n]!;
  out.records[String(id)] = { dataset: r.dataset, description: r.description, category: r.category, values };
}
if (missing.length) throw new Error(`FDC IDs not found in the cached releases: ${missing.join(', ')}`);

await writeFile(resolve(root, 'data-src/composition/usda-fdc.json'), JSON.stringify(out, null, 1) + '\n');
console.log(`usda-fdc.json: ${Object.keys(out.records).length} records`);