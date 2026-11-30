/**
 * Curator helper: search the cached USDA records by description.
 *
 *   npx tsx scripts/find-composition.ts "^Spinach, raw" "drumstick"
 */
import { resolve } from 'node:path';
import { loadUsdaRecords } from './lib/usda.ts';

const records = await loadUsdaRecords(resolve(import.meta.dirname, '../data-src/composition/raw'));
const limit = Number(process.env.LIMIT ?? 8);
for (const term of process.argv.slice(2)) {
  const re = new RegExp(term, 'i');
  const hits = [...records.values()].filter((r) => re.test(r.description));
  console.log(`# ${term} (${hits.length})`);
  for (const r of hits.slice(0, limit)) console.log(`  ${r.fdcId} ${r.dataset === 'usda-fndds' ? 'FN' : 'SR'} | ${r.description}`);
}
