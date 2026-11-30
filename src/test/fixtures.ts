import raw from '../data/generated/dataset.json' with { type: 'json' };
import { buildIndex } from '../data/dataIndex.ts';
import { parseDataset } from '../data/loadDataset.ts';
import { DEFAULT_FILTERS, type FoodFilters } from '../ranking/filters.ts';
import { rankFoods } from '../ranking/rankFoods.ts';
import { buildLexicon } from '../search/lexicon.ts';
import { parseQuery, resolveIntent } from '../search/parseQuery.ts';

/** The real, validated dataset — tests run against production data, not mocks. */
export const data = parseDataset(raw);
export const index = buildIndex(data);
export const lexicon = buildLexicon(data);

export function understand(query: string) {
  const parsed = parseQuery(query, lexicon);
  return { parsed, intent: resolveIntent(parsed.matches, parsed.nutrientFocus) };
}

export function search(query: string, filters: FoodFilters = DEFAULT_FILTERS) {
  const { parsed, intent } = understand(query);
  return { parsed, intent, result: rankFoods(index, intent, filters) };
}

export const medicine = (id: string) => {
  const m = data.medicines.find((x) => x.id === id);
  if (!m) throw new Error(`No medicine ${id}`);
  return m;
};
