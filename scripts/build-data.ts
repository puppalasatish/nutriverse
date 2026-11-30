/**
 * Builds the runtime dataset from the extracted deck and the curation files.
 *
 *   npm run build-data
 *
 * Inputs   data-src/ppt/deck.json, data-src/ppt/image-manifest.json,
 *          data-src/composition/usda-fdc.json (npm run extract-composition),
 *          data-src/curation/*.ts
 * Output   src/data/generated/dataset.json  (validated with Zod + integrity checks)
 *
 * Every food↔concern relationship records where it came from (deck board,
 * deck tile, curated link or nutrient overlap) so the UI can explain it, and
 * every food↔nutrient link records its evidence (deck, curated, or a measured
 * USDA composition record that meets the nutrient's threshold).
 */
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import type { DecodedFood, TileBoard, WellnessBoard } from './lib/interpret.ts';
import {
  checkIntegrity,
  datasetSchema,
  type Allergen,
  type Category,
  type Concern,
  type Dataset,
  type DietPlan,
  type EvidenceLevel,
  type Food,
  type FoodGroup,
  type Limit,
  type Medicine,
  type Nutrient,
  type NutrientEvidence,
  type Pairing,
  type Relationship,
  type Signal,
  type Source,
  type SourceRef,
} from '../src/data/schema.ts';
import { FOOD_SEEDS, type FoodSeed } from '../data-src/curation/foods.ts';
import { NUTRIENT_SEEDS } from '../data-src/curation/nutrients.ts';
import { LIMIT_SEEDS } from '../data-src/curation/limits.ts';
import { LABEL_FOODS, SKIP_TILE_BOARDS } from '../data-src/curation/labels.ts';
import { CONCERN_SEEDS } from '../data-src/curation/concerns.ts';
import { DIET_SEEDS } from '../data-src/curation/diets.ts';
import { SIGNAL_SEEDS } from '../data-src/curation/signals.ts';
import { PAIRING_SEEDS } from '../data-src/curation/pairings.ts';
import { MEDICINE_SEEDS } from '../data-src/curation/medicines.ts';
import { SOURCE_SEEDS } from '../data-src/curation/sources.ts';
import { concernIdFor, RESEARCH, tidy } from '../data-src/curation/research.ts';
import { CATALOG_KINDS, CATALOG_SEEDS, KIND_NOTES, type CatalogSeed } from '../data-src/curation/catalogFoods.ts';
import { LEGACY_COMPOSITION, NUTRIENT_RULES, UMBRELLA_RULES, type RuleResult } from '../data-src/curation/composition.ts';
import { expandFoodGoals } from '../data-src/curation/expandFoodGoals.ts';
import {
  compositionSourceId,
  evaluateRecord,
  formatAmount,
  servingGrams,
  type CompositionFile,
  type CompositionRecord,
} from './lib/composition.ts';

const root = resolve(import.meta.dirname, '..');
const outPath = resolve(root, 'src/data/generated/dataset.json');

interface DeckJson {
  source: { file: string; slideCount: number };
  decodedFoods: DecodedFood[];
  wellnessBoards: WellnessBoard[];
  tileBoards: TileBoard[];
}
type ManifestEntry = { media: string; slide: number | null; color: string; sizes: number[] };

const deck = JSON.parse(await readFile(resolve(root, 'data-src/ppt/deck.json'), 'utf8')) as DeckJson;
const manifest = JSON.parse(
  await readFile(resolve(root, 'data-src/ppt/image-manifest.json'), 'utf8'),
) as Record<string, ManifestEntry>;
const pkg = JSON.parse(await readFile(resolve(root, 'package.json'), 'utf8')) as { version: string };
const composition = JSON.parse(
  await readFile(resolve(root, 'data-src/composition/usda-fdc.json'), 'utf8'),
) as CompositionFile;
function compositionRecord(fdcId: number): CompositionRecord {
  const r = composition.records[String(fdcId)];
  if (!r) throw new Error(`usda-fdc.json has no record ${fdcId} — run npm run extract-composition`);
  return r;
}

const warnings: string[] = [];
const warn = (msg: string) => warnings.push(msg);
const uniq = <T>(xs: T[]) => [...new Set(xs)];
const deckRef = (slide?: number | null): SourceRef => (slide ? { sourceId: 'deck', slide } : { sourceId: 'deck' });

// ───────────────────────────── text helpers ─────────────────────────────

const ACRONYMS = new Set(['ala', 'epa', 'dha', 'mufa', 'pufa', 'gi', 'bp', 'ors', 'ldl', 'hdl']);

function titleCase(s: string): string {
  if (s !== s.toUpperCase()) return s;
  return s
    .toLowerCase()
    .replace(/[a-z0-9]+/g, (w) => (ACRONYMS.has(w) ? w.toUpperCase() : /^b\d+$/.test(w) ? w.toUpperCase() : w))
    .replace(/(^|[\s\-/(&·+])([a-z])/g, (_, p: string, c: string) => p + c.toUpperCase());
}

function sentences(s: string): string[] {
  return s
    .split(/(?<=[.!?])\s+(?=[A-Z0-9“"(₹])/)
    .map((x) => x.trim())
    .filter(Boolean);
}

const joinList = (xs: string[]) => (xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs.at(-1)}`);

const norm = (s: string) =>
  s
    .toLowerCase()
    .replace(/[’']/g, '')
    .replace(/\s+/g, ' ')
    .trim();

// ───────────────────────────── foods ─────────────────────────────

const CODE_DEFAULTS: Record<string, { categories: Category[]; group: FoodGroup }> = {
  NUT: { categories: ['nuts'], group: 'nuts-seeds' },
  'DRY FRUIT': { categories: ['dry-fruits'], group: 'nuts-seeds' },
  FRUIT: { categories: ['fruits'], group: 'fruit' },
  VEG: { categories: ['vegetables'], group: 'vegetable' },
  PULSE: { categories: ['pulses'], group: 'pulses-grains' },
  GRAIN: { categories: ['grains'], group: 'pulses-grains' },
  DAIRY: { categories: ['dairy'], group: 'dairy' },
  'NON-VEG': { categories: ['meat'], group: 'non-veg' },
  SPICE: { categories: ['spices'], group: 'kitchen' },
  HERB: { categories: ['herbs'], group: 'kitchen' },
  OIL: { categories: ['oils'], group: 'kitchen' },
  SEED: { categories: ['seeds'], group: 'nuts-seeds' },
};
/** Seeds the deck decodes but that are used like spices. */
const SPICE_SEEDS = new Set(['ajwain', 'fenugreek-seeds', 'kalonji', 'cumin', 'fennel-seeds', 'dill-seeds', 'poppy-seeds']);
const GLUTEN = new Set(['whole-wheat-atta', 'barley', 'sattu']);

/** Tile boards on the nutrient slides (8–33) and the nutrient they list. */
const NUTRIENT_BOARDS: Record<string, string> = {
  '8:protein': 'protein',
  '9:carbs': 'complex-carbs',
  '10:healthy fats': 'healthy-fats',
  '11:omega-3': 'omega-3',
  '12:fiber': 'fiber',
  '13:water': 'water',
  '14:electrolytes': 'electrolytes',
  '16:a': 'vitamin-a',
  '17:b-complex': 'b-vitamins',
  '18:b12': 'vitamin-b12',
  '19:d': 'vitamin-d',
  '20:c': 'vitamin-c',
  '21:e': 'vitamin-e',
  '21:k': 'vitamin-k',
  '23:calcium': 'calcium',
  '24:iron': 'iron',
  '25:magnesium': 'magnesium',
  '25:zinc': 'zinc',
  '26:potassium': 'potassium',
  '27:iodine': 'iodine',
  '29:vitamin d': 'vitamin-d',
  '29:calcium': 'calcium',
  '30:vitamin c': 'vitamin-c',
  '30:iron': 'iron',
};

const decodedBySlide = new Map(deck.decodedFoods.map((f) => [f.slide, f]));

function foodName(seed: FoodSeed, decoded?: DecodedFood): string {
  if (seed.manual) return seed.manual.name;
  if (decoded) return decoded.name;
  throw new Error(`food ${seed.id} has neither a decoded slide nor manual content`);
}

const foods: Food[] = [];
const foodText = new Map<string, string>();
for (const seed of FOOD_SEEDS) {
  const decoded = seed.decodedSlide ? decodedBySlide.get(seed.decodedSlide) : undefined;
  if (seed.decodedSlide && !decoded) throw new Error(`food ${seed.id}: slide ${seed.decodedSlide} is not a decoded food`);
  const defaults = decoded ? CODE_DEFAULTS[decoded.code] : undefined;
  if (decoded && !defaults) throw new Error(`food ${seed.id}: unknown deck code ${decoded.code}`);

  let categories = seed.categories ?? defaults?.categories ?? ['dishes'];
  let group = seed.group ?? defaults?.group ?? 'kitchen';
  if (SPICE_SEEDS.has(seed.id)) {
    categories = uniq<Category>(['seeds', 'spices', ...categories]);
    group = 'kitchen';
  }
  const diet = seed.diet ?? (decoded?.code === 'NON-VEG' ? 'non-veg' : 'veg');
  const allergens = uniq<Allergen>([...(seed.allergens ?? []), ...(GLUTEN.has(seed.id) ? (['gluten'] as const) : [])]);

  const m = manifest[seed.id];
  const name = foodName(seed, decoded);
  const image = m
    ? { base: `assets/foods/${seed.id}`, sizes: m.sizes, color: m.color, alt: `${name.replace(/\s*\(.*\)$/, '')}` }
    : null;
  if (!image) warn(`food ${seed.id}: no image in manifest`);

  let food: Food;
  if (seed.manual) {
    const mf = seed.manual;
    food = {
      id: seed.id,
      name: mf.name,
      localNames: mf.localNames,
      alternateNames: seed.aliases ?? [],
      categories,
      group,
      diet,
      tagline: mf.tagline,
      image,
      serving: mf.serving,
      calories: mf.calories,
      highlights: mf.highlights,
      nutrients: [],
      nutrientEvidence: [],
      composition: null,
      benefits: mf.benefits,
      preparationTips: mf.preparationTips,
      cautionConditions: mf.cautionConditions,
      allergens,
      sourceRefs: mf.sourceIds.map((sourceId) => (sourceId === 'deck' ? deckRef(mf.slide) : { sourceId })),
      datasetConfidence: seed.art ? 0.75 : 0.85,
      featured: seed.featured ?? false,
    };
    foodText.set(seed.id, [mf.tagline, ...mf.highlights.map((h) => h.label), ...mf.benefits].join(' '));
  } else {
    const d = decoded!;
    const kcal = d.stats.find((s) => /^kcal$/i.test(s.label.trim()));
    food = {
      id: seed.id,
      name: d.name,
      localNames: d.localName ? [d.localName] : [],
      alternateNames: seed.aliases ?? [],
      categories,
      group,
      diet,
      tagline: titleCase(d.tagline),
      image,
      serving: d.serving,
      calories: kcal ? Number.parseFloat(kcal.value.replace(/[^\d.]/g, '')) || null : null,
      highlights: d.stats.filter((s) => s !== kcal),
      nutrients: [],
      nutrientEvidence: [],
      composition: null,
      benefits: sentences(d.why),
      preparationTips: sentences(d.howTo),
      cautionConditions: sentences(d.caution),
      allergens,
      sourceRefs: [deckRef(d.slide)],
      datasetConfidence: 1,
      featured: seed.featured ?? false,
    };
    if (kcal) food.highlights.unshift({ value: kcal.value.includes('kcal') ? kcal.value : `${kcal.value} kcal`, label: 'energy' });
    foodText.set(seed.id, [d.tagline, ...d.stats.map((s) => s.label), d.why].join(' '));
  }
  foods.push(food);
}
const foodById = new Map(foods.map((f) => [f.id, f]));

// ───────────────────────────── label resolution ─────────────────────────────

const foodLookup = new Map<string, string>();
const addLookup = (key: string, id: string) => {
  const k = norm(key);
  if (k && !foodLookup.has(k)) foodLookup.set(k, id);
};
for (const f of foods) addLookup(f.id, f.id);
for (const f of foods) {
  addLookup(f.id.replace(/-/g, ' '), f.id);
  addLookup(f.name, f.id);
  addLookup(f.name.replace(/\s*\(.*\)$/, ''), f.id);
  for (const n of f.localNames) addLookup(n, f.id);
  for (const a of f.alternateNames) addLookup(a, f.id);
}

/** Food ids for a deck caption; [] = deliberately not a food; null = unknown. */
function resolveLabel(label: string): string[] | null {
  const full = norm(label);
  const head = norm(label.split(' · ')[0]!);
  for (const key of [full, head]) {
    if (key in LABEL_FOODS) return LABEL_FOODS[key]!;
  }
  for (const key of [full, head, head.replace(/s$/, ''), head.replace(/es$/, '')]) {
    const id = foodLookup.get(key);
    if (id) return [id];
  }
  return null;
}

const unmappedLabels = new Map<string, Set<number>>();
function foodsForLabel(label: string, slide: number): string[] {
  const ids = resolveLabel(label);
  if (ids === null) {
    const slides = unmappedLabels.get(label) ?? new Set<number>();
    slides.add(slide);
    unmappedLabels.set(label, slides);
    return [];
  }
  for (const id of ids) if (!foodById.has(id)) throw new Error(`label "${label}" maps to unknown food ${id}`);
  return ids;
}

// ───────────────────────────── nutrients ─────────────────────────────

const nutrientFoods = new Map<string, string[]>(NUTRIENT_SEEDS.map((n) => [n.id, []]));
const nutrientExclusions = new Map(FOOD_SEEDS.map((f) => [f.id, new Set(f.excludeNutrients ?? [])]));
for (const [foodId, ids] of nutrientExclusions) {
  for (const id of ids) if (!nutrientFoods.has(id)) throw new Error(`food ${foodId}: unknown excluded nutrient ${id}`);
}
type EvidenceDraft = Omit<NutrientEvidence, 'nutrientId'>;
const noAmount = { amount: null, unit: null, per: null, percentReference: null, level: null } as const;
const deckEvidence = (slide: number | null | undefined, note: string | null = null): EvidenceDraft => ({
  origin: 'deck',
  sourceId: 'deck',
  ...(slide ? { slide } : {}),
  ...noAmount,
  note,
});
/** Links a food to a nutrient, keeping the first piece of evidence per (nutrient, origin). */
const tag = (foodId: string, nutrientId: string, ev: EvidenceDraft) => {
  if (nutrientExclusions.get(foodId)?.has(nutrientId)) return;
  const food = foodById.get(foodId)!;
  const list = nutrientFoods.get(nutrientId);
  if (!list) throw new Error(`unknown nutrient ${nutrientId}`);
  if (!food.nutrients.includes(nutrientId)) food.nutrients.push(nutrientId);
  if (!list.includes(foodId)) list.push(foodId);
  if (!food.nutrientEvidence.some((e) => e.nutrientId === nutrientId && e.origin === ev.origin)) {
    food.nutrientEvidence.push({ nutrientId, ...ev });
  }
};
const foodSeedById = new Map(FOOD_SEEDS.map((s) => [s.id, s]));

// Deck nutrient boards first so the deck's own ordering leads each nutrient's food list.
for (const board of deck.tileBoards) {
  const nutrientId = NUTRIENT_BOARDS[`${board.slide}:${board.title.toLowerCase()}`];
  if (!nutrientId) continue;
  for (const tile of board.tiles) {
    for (const id of foodsForLabel(tile.label, board.slide)) tag(id, nutrientId, deckEvidence(board.slide, 'On the deck’s nutrient board.'));
  }
}
for (const n of NUTRIENT_SEEDS) {
  if (!n.pattern) continue;
  for (const f of foods) {
    if (!n.pattern.test(foodText.get(f.id) ?? '')) continue;
    const seed = foodSeedById.get(f.id)!;
    const cited = seed.manual?.sourceIds.find((s) => s !== 'deck');
    tag(
      f.id,
      n.id,
      cited
        ? { origin: 'curated', sourceId: cited, ...noAmount, note: 'Named in the curated food notes.' }
        : deckEvidence(seed.decodedSlide ?? seed.manual?.slide, 'Named in the deck’s food card.'),
    );
  }
}
for (const seed of FOOD_SEEDS) {
  for (const n of seed.nutrients ?? []) {
    const ref = foodById.get(seed.id)!.sourceRefs[0]!;
    tag(seed.id, n, {
      origin: 'curated',
      sourceId: ref.sourceId,
      ...(ref.slide ? { slide: ref.slide } : {}),
      ...noAmount,
      note: 'Added during curation.',
    });
  }
}

// ───────────────────────────── measured composition (USDA FoodData Central) ─────────────────────────────

/** Deck/curated nutrients of the original foods; concern relationships are derived from these only. */
const legacyNutrients = new Map(foods.map((f) => [f.id, [...f.nutrients]]));
const nutrientSeedById = new Map(NUTRIENT_SEEDS.map((n) => [n.id, n]));
const ruleById = new Map(NUTRIENT_RULES.map((r) => [r.nutrientId, r]));
const ruleSources = new Map<string, string[]>(NUTRIENT_RULES.map((r) => [r.nutrientId, r.sources]));
for (const [id, u] of Object.entries(UMBRELLA_RULES)) {
  ruleSources.set(id, uniq(u.components.flatMap((c) => ruleSources.get(c) ?? [])));
}
for (const id of [...ruleById.keys(), ...Object.keys(UMBRELLA_RULES)]) {
  if (!nutrientSeedById.has(id)) throw new Error(`composition rule for unknown nutrient ${id}`);
}
for (const [id, l] of [...Object.entries(LEGACY_COMPOSITION), ...CATALOG_SEEDS.map((s) => [s.id, s] as const)]) {
  for (const n of l.excludeNutrients ?? []) if (!nutrientSeedById.has(n)) throw new Error(`${id}: unknown excluded nutrient ${n}`);
}
const usedRecords = new Set<number>();

function applyComposition(
  food: Food,
  fdcId: number,
  match: 'exact' | 'close' | 'proxy',
  note: string | undefined,
  opts: { grams: number; liquid: boolean; exclude?: Iterable<string> },
): Map<string, RuleResult> {
  const record = compositionRecord(fdcId);
  const sourceId = compositionSourceId(fdcId);
  usedRecords.add(fdcId);
  food.composition = { sourceId, recordId: String(fdcId), description: record.description, match, note: note ?? null };
  if (!food.sourceRefs.some((r) => r.sourceId === sourceId)) food.sourceRefs.push({ sourceId });
  // A proxy is a different species or product: show it for context, but link nothing from it.
  if (match === 'proxy') return new Map();
  const results = evaluateRecord(record, opts);
  for (const [nutrientId, r] of results) {
    tag(food.id, nutrientId, {
      origin: 'composition',
      sourceId,
      amount: r.amount,
      unit: r.unit,
      per: r.amount === null ? null : '100 g',
      percentReference: r.percentReference,
      level: r.level,
      note: r.note,
    });
  }
  return results;
}

for (const [foodId, link] of Object.entries(LEGACY_COMPOSITION)) {
  const food = foodById.get(foodId);
  if (!food) throw new Error(`LEGACY_COMPOSITION: unknown food ${foodId}`);
  const grams =
    link.servingGrams ?? servingGrams(food.serving) ?? (food.group === 'kitchen' ? 2 : food.group === 'drinks' ? 240 : 100);
  applyComposition(food, link.fdcId, link.match, link.note, {
    grams,
    liquid: link.liquid ?? food.group === 'drinks',
    exclude: [...(nutrientExclusions.get(foodId) ?? []), ...(link.excludeNutrients ?? [])],
  });
}

// ───────────────────────────── catalog foods (built from USDA records) ─────────────────────────────

const ALLERGEN_NAMES: Record<Allergen, string> = {
  'tree-nuts': 'tree nuts',
  peanuts: 'peanuts',
  milk: 'milk',
  egg: 'egg',
  fish: 'fish',
  shellfish: 'shellfish',
  soy: 'soy',
  gluten: 'gluten',
  sesame: 'sesame',
  mustard: 'mustard',
};
const levelRank = (r: RuleResult) => (r.level === 'high' ? 1 : 0);
const lowerName = (id: string) => {
  const n = nutrientSeedById.get(id)!.shortName;
  return /^[A-Z][a-z]/.test(n) && !/^Vit /.test(n) ? n.toLowerCase() : n;
};

/** Names already used by a food, normalised; a catalog food may not reuse one. */
const takenNames = new Map<string, string>();
for (const f of foods) {
  for (const n of [f.id, f.id.replace(/-/g, ' '), f.name, f.name.replace(/\s*\(.*\)$/, ''), ...f.localNames, ...f.alternateNames]) {
    if (norm(n)) takenNames.set(norm(n), f.id);
  }
}
const catalogNames = new Map<string, string>();
// A proxy record describes a different food, so another food may use it as its own exact match.
const legacyRecords = new Map(
  Object.entries(LEGACY_COMPOSITION)
    .filter(([, l]) => l.match !== 'proxy')
    .map(([id, l]) => [l.fdcId, id]),
);
const collisions: string[] = [];
for (const seed of CATALOG_SEEDS) {
  if (foodById.has(seed.id) || catalogNames.has(norm(seed.id))) collisions.push(`${seed.id}: duplicate food id`);
  const recordOwner = legacyRecords.get(seed.fdcId);
  if (recordOwner) collisions.push(`${seed.id}: USDA record ${seed.fdcId} already describes ${recordOwner}`);
  legacyRecords.set(seed.fdcId, seed.id);
  for (const n of uniq([seed.id.replace(/-/g, ' '), seed.name, ...seed.localNames, ...seed.aliases].map(norm))) {
    const owner = takenNames.get(n);
    if (owner && owner !== seed.id) collisions.push(`${seed.id}: "${n}" already names ${owner}`);
    takenNames.set(n, seed.id);
    catalogNames.set(n, seed.id);
  }
}
if (collisions.length) throw new Error(`catalog food collisions:\n  ${collisions.join('\n  ')}`);

function catalogFood(seed: CatalogSeed): Food {
  const kind = CATALOG_KINDS[seed.kind];
  const record = compositionRecord(seed.fdcId);
  const v = record.values;
  const liquid = seed.liquid ?? kind.group === 'drinks';
  const perServing = (x: number) => (x * seed.grams) / 100;
  const allergens = uniq<Allergen>(seed.allergens ?? kind.allergens);
  const food: Food = {
    id: seed.id,
    name: seed.name,
    localNames: seed.localNames,
    alternateNames: seed.aliases,
    categories: seed.categories ?? kind.categories,
    group: seed.group ?? kind.group,
    diet: seed.diet ?? kind.diet,
    tagline: '',
    image: null,
    serving: `per ${seed.serving} (${seed.grams} ${liquid ? 'ml' : 'g'})`,
    calories: v['208'] == null ? null : Math.round(perServing(v['208'])),
    highlights: [],
    nutrients: [],
    nutrientEvidence: [],
    composition: null,
    benefits: [],
    preparationTips: [],
    cautionConditions: [],
    allergens,
    sourceRefs: [],
    datasetConfidence: seed.match === 'exact' ? 0.8 : 0.7,
    featured: false,
  };
  foods.push(food);
  foodById.set(food.id, food);
  const results = applyComposition(food, seed.fdcId, seed.match, seed.note, {
    grams: seed.grams,
    liquid,
    exclude: seed.excludeNutrients,
  });
  for (const sourceId of seed.sources ?? []) food.sourceRefs.push({ sourceId });

  // Umbrella topics repeat their components, so text uses the specific nutrients.
  const ranked = [...results]
    .filter(([id]) => !(id in UMBRELLA_RULES))
    .sort(([, a], [, b]) => levelRank(b) - levelRank(a) || (b.percentReference ?? 0) - (a.percentReference ?? 0));

  if (food.calories !== null) food.highlights.push({ value: `${food.calories} kcal`, label: 'energy' });
  for (const [id, r] of ranked.filter(([, r]) => r.amount !== null && r.unit !== null).slice(0, 3)) {
    food.highlights.push({ value: formatAmount(perServing(r.amount!), r.unit!), label: nutrientSeedById.get(id)!.shortName });
  }

  const highs = ranked.filter(([, r]) => r.level === 'high').map(([id]) => lowerName(id));
  const srcs = ranked.filter(([, r]) => r.level === 'source').map(([id]) => lowerName(id));
  const parts = [
    highs.length ? `High in ${joinList(highs.slice(0, 3))}` : null,
    srcs.length && highs.length < 3 ? `${highs.length ? 'source' : 'A source'} of ${joinList(srcs.slice(0, 3 - highs.length))}` : null,
  ].filter(Boolean);
  food.tagline = seed.tagline ?? (parts.length ? parts.join(' · ') : `Adds variety — no single nutrient stands out per 100 ${liquid ? 'ml' : 'g'}`);

  for (const [id, r] of ranked.slice(0, 6)) {
    const n = nutrientSeedById.get(id)!;
    const measure =
      r.amount !== null && r.unit !== null
        ? ` (${formatAmount(r.amount, r.unit)} per 100 g${r.percentReference !== null ? `, ${Math.round(r.percentReference)}% of the reference intake` : ''})`
        : '';
    food.benefits.push(`${r.level === 'high' ? 'High in' : 'A source of'} ${n.name}${measure} — ${lowerFirst(n.functions[0]!)}.`);
  }
  if (!food.benefits.length) {
    food.benefits.push(
      `USDA’s analysis${v['208'] != null ? ` (${Math.round(v['208'])} kcal per 100 g)` : ''} shows no nutrient reaching the source level used here — enjoy it for flavour and variety.`,
    );
  }

  const notes = KIND_NOTES[seed.kind];
  food.preparationTips = uniq([notes.tip, ...(seed.tip ? [seed.tip] : [])]);
  const cautions = [notes.caution, ...(seed.caution ? [seed.caution] : [])];
  if (allergens.length) cautions.push(`Contains ${joinList(allergens.map((a) => ALLERGEN_NAMES[a]))} — avoid if you are allergic.`);
  if (results.get('vitamin-k')?.level === 'high') {
    cautions.push('Rich in vitamin K — if you take warfarin, keep the amount you eat steady rather than avoiding it.');
  }
  if (results.get('potassium')?.level === 'high') {
    cautions.push('High in potassium — check with your doctor or dietitian if you follow a low-potassium (kidney) diet.');
  }
  const flag = (no: string, limit: number, text: (x: string) => string) => {
    const x = v[no];
    if (x != null && x > limit) cautions.push(text(formatAmount(x, no === '307' || no === '262' ? 'mg' : 'g')));
  };
  flag('307', 600, (x) => `Salty: ${x} sodium per 100 g — keep portions small if you watch your salt.`);
  flag('606', 5, (x) => `High in saturated fat (${x} per 100 g).`);
  if (seed.kind !== 'spice' && seed.kind !== 'herb') {
    flag('269', 22.5, (x) => `High in sugars (${x} per 100 g) — keep portions small if you are managing blood sugar.`);
  }
  flag('262', 0, (x) => `Contains caffeine (${x} per 100 g).`);
  food.cautionConditions = uniq(cautions);
  return food;
}
for (const seed of CATALOG_SEEDS) catalogFood(seed);

/** Deck/curated order first (the deck's own ranking), then measured foods by strength. */
function orderedFoods(nutrientId: string): string[] {
  const list = nutrientFoods.get(nutrientId)!;
  const legacy = list.filter((id) => legacyNutrients.get(id)?.includes(nutrientId));
  const strength = (id: string) => {
    const e = foodById.get(id)!.nutrientEvidence.find((x) => x.nutrientId === nutrientId && x.origin === 'composition');
    return (e?.level === 'high' ? 1e6 : 0) + (e?.percentReference ?? e?.amount ?? 0);
  };
  const measured = list.filter((id) => !legacy.includes(id)).sort((a, b) => strength(b) - strength(a) || a.localeCompare(b));
  return [...legacy, ...measured];
}

const nutrients: Nutrient[] = NUTRIENT_SEEDS.map(({ slides, pattern: _pattern, qualifier, sources: extra, ...n }) => {
  const refs = dedupeRefs([
    ...slides.map((s) => deckRef(s)),
    ...uniq([...(extra ?? []), ...(ruleSources.get(n.id) ?? [])]).map((sourceId) => ({ sourceId })),
  ]);
  return {
    ...n,
    qualifier: qualifier ?? null,
    threshold: ruleById.get(n.id)?.threshold ?? UMBRELLA_RULES[n.id]?.threshold ?? null,
    foodIds: orderedFoods(n.id),
    sourceRefs: refs.length ? refs : [{ sourceId: 'icmr-nin-rda-2020' }],
  };
});
const nutrientById = new Map(nutrients.map((n) => [n.id, n]));
for (const n of nutrients) if (n.foodIds.length === 0) warn(`nutrient ${n.id}: no foods tagged`);

// ───────────────────────────── limits ─────────────────────────────

const limits: Limit[] = LIMIT_SEEDS.map((l) => {
  const m = manifest[l.id];
  return {
    id: l.id,
    name: l.name,
    aliases: l.aliases,
    image: m ? { base: `assets/foods/${l.id}`, sizes: m.sizes, color: m.color, alt: l.name } : null,
    why: l.why,
    sourceRefs: [deckRef(l.slide)],
  };
});
const limitByLabel = new Map<string, string>();
for (const l of LIMIT_SEEDS) for (const label of l.labels) limitByLabel.set(norm(label), l.id);

// ───────────────────────────── concerns & relationships ─────────────────────────────

const relationships: Relationship[] = [];
const concerns: Concern[] = [];
const boardBySlide = new Map(deck.wellnessBoards.map((b) => [b.slide, b]));
const nutrientList = (ids: string[]) => ids.map((id) => nutrientById.get(id)!.shortName);

const ORIGIN_RANK: Record<Relationship['origin'], number> = { curated: 3, 'deck-board': 2, 'deck-tile': 1, nutrient: 0 };

for (const seed of CONCERN_SEEDS) {
  const drafts = new Map<string, Relationship>();
  const overlap = (foodId: string) => (legacyNutrients.get(foodId) ?? []).filter((n) => seed.keyNutrients.includes(n));
  const evidenceFor = (foodId: string): EvidenceLevel => (overlap(foodId).length ? 'nutrient-basis' : 'traditional');
  const put = (r: Relationship) => {
    const prev = drafts.get(r.foodId);
    if (!prev) return void drafts.set(r.foodId, r);
    const better =
      r.relevanceScore > prev.relevanceScore ||
      (r.relevanceScore === prev.relevanceScore && ORIGIN_RANK[r.origin] > ORIGIN_RANK[prev.origin]);
    const winner = better ? r : prev;
    // Curated wording is more specific than template wording — keep it even when a deck board scores higher.
    if (prev.origin === 'curated' && r.origin !== 'curated' && better) {
      winner.reason = prev.reason;
      winner.evidenceLevel = prev.evidenceLevel;
      winner.caution = prev.caution;
    }
    winner.sourceRefs = dedupeRefs([...winner.sourceRefs, ...(better ? prev.sourceRefs : r.sourceRefs)]);
    drafts.set(r.foodId, winner);
  };
  const lifestyleTips = [...seed.tips];
  const labTests = [...(seed.labTests ?? [])];
  const avoid = new Map<string, string | null>();
  const nonFoodTiles: string[] = [];

  if (seed.board) {
    const board = boardBySlide.get(seed.board);
    if (!board) throw new Error(`concern ${seed.id}: slide ${seed.board} is not a wellness board`);
    board.eatMore.items.forEach((item, i) => {
      const ids = foodsForLabel(item.label, board.slide);
      if (ids.length === 0 && resolveLabel(item.label)) nonFoodTiles.push(item.label);
      ids.forEach((foodId, j) => {
        const nut = overlap(foodId);
        put({
          foodId,
          concernId: seed.id,
          relevanceScore: round(0.96 - i * 0.01 - j * 0.005),
          reason: `On the deck’s “${board.eatMore.title}” board — ${lowerFirst(board.eatMore.subtitle)}.${nut.length ? ` Brings ${joinList(nutrientList(nut))}.` : ''}`,
          nutrients: nut,
          evidenceLevel: evidenceFor(foodId),
          caution: null,
          origin: 'deck-board',
          sourceRefs: [deckRef(board.slide)],
        });
      });
    });
    for (const item of board.limit.items) {
      const limitId = limitByLabel.get(norm(item.label));
      if (limitId) avoid.set(limitId, null);
      else warn(`concern ${seed.id}: board ${board.slide} limit "${item.label}" has no limit id`);
    }
    for (const tip of [board.eatMore.tip, board.limit.tip]) {
      if (!tip) continue;
      if (/\d/.test(tip) && /[<>%]|mg|ng|pg|hba1c|tsh|ldl/i.test(tip)) labTests.push(`Deck target: ${tip}`);
      else lifestyleTips.push(tip.endsWith('.') ? tip : `${tip}.`);
    }
  }

  for (const [slide, title, base] of seed.tiles ?? []) {
    const board = deck.tileBoards.find((b) => b.slide === slide && b.title.toLowerCase() === title.toLowerCase());
    if (!board) throw new Error(`concern ${seed.id}: no tile board "${title}" on slide ${slide}`);
    if (SKIP_TILE_BOARDS.has(`${board.slide}:${board.eyebrow}`)) {
      warn(`concern ${seed.id}: tile board ${slide}:${board.eyebrow} is in SKIP_TILE_BOARDS`);
      continue;
    }
    board.tiles.forEach((tile, i) => {
      const ids = foodsForLabel(tile.label, board.slide);
      if (ids.length === 0 && resolveLabel(tile.label)) nonFoodTiles.push(tile.label);
      ids.forEach((foodId, j) => {
        const nut = overlap(foodId);
        put({
          foodId,
          concernId: seed.id,
          relevanceScore: round(base - i * 0.005 - j * 0.003),
          reason: `Featured on the deck’s “${board.title}” board${board.subtitle && seed.id !== 'kidney-care' ? ` — ${lowerFirst(board.subtitle)}` : ''}.${nut.length ? ` Brings ${joinList(nutrientList(nut))}.` : ''}`,
          nutrients: nut,
          evidenceLevel: evidenceFor(foodId),
          caution: null,
          origin: 'deck-tile',
          sourceRefs: [deckRef(board.slide)],
        });
      });
    });
  }

  for (const c of seed.curated ?? []) {
    if (!foodById.has(c.food)) throw new Error(`concern ${seed.id}: curated food ${c.food} is unknown`);
    const refs: SourceRef[] = [
      ...(c.slide ? [deckRef(c.slide)] : []),
      ...(c.sources ?? []).map((sourceId) => ({ sourceId })),
    ];
    put({
      foodId: c.food,
      concernId: seed.id,
      relevanceScore: c.score,
      reason: c.reason,
      nutrients: c.nutrients ?? overlap(c.food),
      evidenceLevel: c.evidence,
      caution: c.caution ?? null,
      origin: 'curated',
      sourceRefs: refs.length ? refs : seed.sources.slice(0, 2),
    });
  }

  if (seed.derive !== false && seed.keyNutrients.length) {
    const excluded = new Set(seed.exclude ?? []);
    const candidates = foods
      .filter((f) => legacyNutrients.has(f.id) && !drafts.has(f.id) && !excluded.has(f.id) && f.group !== 'kitchen' && f.id !== 'ors')
      .map((f) => ({ f, nut: overlap(f.id) }))
      .filter((x) => x.nut.length > 0)
      .sort(
        (a, b) =>
          b.nut.length - a.nut.length ||
          Number(b.f.featured) - Number(a.f.featured) ||
          b.f.datasetConfidence - a.f.datasetConfidence ||
          a.f.id.localeCompare(b.f.id),
      )
      .slice(0, 6);
    for (const { f, nut } of candidates) {
      put({
        foodId: f.id,
        concernId: seed.id,
        relevanceScore: round(Math.min(0.65, 0.55 + (0.1 * nut.length) / seed.keyNutrients.length)),
        reason: `A source of ${joinList(nutrientList(nut))} — key nutrients for ${lowerFirst(seed.name)}.`,
        nutrients: nut,
        evidenceLevel: 'nutrient-basis',
        caution: null,
        origin: 'nutrient',
        sourceRefs: f.sourceRefs.slice(0, 1),
      });
    }
  }

  for (const a of seed.avoid ?? []) avoid.set(a.limit, a.note ?? avoid.get(a.limit) ?? null);
  if (nonFoodTiles.length) {
    lifestyleTips.push(`Also on the deck board: ${joinList(uniq(nonFoodTiles))}.`);
  }

  const rels = [...drafts.values()].sort((a, b) => b.relevanceScore - a.relevanceScore);
  relationships.push(...rels);
  concerns.push({
    id: seed.id,
    name: seed.name,
    headline: seed.headline,
    kind: seed.kind,
    icon: seed.icon,
    aliases: seed.aliases,
    description: seed.description,
    notice: seed.notice ?? null,
    keyNutrients: seed.keyNutrients,
    avoidOrLimit: [...avoid].map(([limitId, note]) => ({ limitId, note })),
    lifestyleTips: uniq(lifestyleTips),
    escalationRules: seed.escalation,
    labTests: uniq(labTests),
    guidance: guidanceFor(seed.id),
    medicineIds: MEDICINE_SEEDS.filter((m) => m.relatedConcernIds.includes(seed.id)).map((m) => m.id),
    related: seed.related,
    chip: seed.chip ?? false,
    sourceRefs: dedupeRefs([...seed.sources, ...guidanceFor(seed.id).map((g) => ({ sourceId: g.sourceId }))]),
  });
}

function guidanceFor(concernId: string): Concern['guidance'] {
  return RESEARCH.concernNotes
    .filter((n) => concernIdFor(n.concernId) === concernId)
    .flatMap((n) => [
      ...n.notes.map((g) => ({ kind: 'note' as const, text: tidy(g.text), sourceId: g.sourceId })),
      ...n.seekCareIf.map((g) => ({ kind: 'seek-care' as const, text: tidy(g.text), sourceId: g.sourceId })),
    ]);
}

function dedupeRefs(refs: SourceRef[]): SourceRef[] {
  const seen = new Set<string>();
  return refs.filter((r) => {
    const key = `${r.sourceId}:${r.slide ?? ''}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
function round(n: number) {
  return Math.round(Math.max(0, Math.min(1, n)) * 1000) / 1000;
}
function lowerFirst(s: string) {
  return /^[A-Z][a-z]/.test(s) ? s[0]!.toLowerCase() + s.slice(1) : s;
}

// ───────────────────────────── the rest ─────────────────────────────

const pairings: Pairing[] = PAIRING_SEEDS.map((p) => ({
  id: p.id,
  title: p.title,
  foodIds: p.foods,
  nutrientIds: p.nutrients,
  note: p.note,
  sourceRefs: [deckRef(p.slide)],
}));

const diets: DietPlan[] = DIET_SEEDS.map((d) => ({
  id: d.id,
  name: d.name,
  eyebrow: d.eyebrow,
  summary: d.summary,
  rule: d.rule,
  stance: d.stance,
  goodForLabel: d.goodForLabel,
  goodFor: d.goodFor,
  avoidLabel: d.avoidLabel,
  avoidIf: d.avoidIf,
  verdict: d.verdict,
  bestFor: d.bestFor,
  foodIds: d.foods,
  limitIds: d.limits,
  concernIds: d.concerns,
  sourceRefs: [deckRef(d.slide), deckRef(87)],
}));

const signals: Signal[] = SIGNAL_SEEDS.map((s) => ({
  id: s.id,
  title: s.title,
  kind: s.kind,
  nutrientId: s.nutrient ?? null,
  limitId: s.limit ?? null,
  signs: s.signs,
  phrases: s.phrases,
  fix: s.fix,
  foodIds: s.foods,
  sourceRefs: [deckRef(s.slide), deckRef(70)],
}));

const medicines: Medicine[] = MEDICINE_SEEDS.map(({ sources, ...m }) => ({
  ...m,
  sourceRefs: sources.map((sourceId) => ({ sourceId })),
}));

// ───────────────────────────── sources & food goals ─────────────────────────────

const DATASET_YEARS: Record<CompositionRecord['dataset'], number> = { 'usda-sr-legacy': 2018, 'usda-fndds': 2024 };
const extraSources: Source[] = [
  ...composition.meta.datasets.map((d) => ({
    id: d.id,
    title: d.title,
    publisher: 'USDA Agricultural Research Service',
    kind: 'composition-table' as const,
    url: d.url,
    year: DATASET_YEARS[d.id as CompositionRecord['dataset']] ?? null,
    note: `${composition.meta.license}. Release ${d.release}; values are ${composition.meta.basis}. A compact extract is cached in data-src/composition/usda-fdc.json.`,
  })),
  {
    id: 'eu-nutrition-claims-2006',
    title: 'Regulation (EC) No 1924/2006 on nutrition and health claims made on foods (Annex: nutrition claims)',
    publisher: 'European Union',
    kind: 'guideline',
    url: 'https://eur-lex.europa.eu/eli/reg/2006/1924/oj',
    year: 2006,
    note: 'Source/high conditions for vitamins, minerals, protein, fibre, omega-3 and unsaturated fat used as composition thresholds.',
  },
  {
    id: 'eu-nrv-2011',
    title: 'Regulation (EU) No 1169/2011 on food information to consumers (Annex XIII: nutrient reference values)',
    publisher: 'European Union',
    kind: 'guideline',
    url: 'https://eur-lex.europa.eu/eli/reg/2011/1169/oj',
    year: 2011,
    note: 'Adult reference values for vitamins and minerals; 15% per 100 g (7.5% per 100 ml for drinks) is a significant amount.',
  },
  {
    id: 'who-protein-2007',
    title: 'Protein and amino acid requirements in human nutrition (WHO Technical Report Series 935)',
    publisher: 'WHO/FAO/UNU',
    kind: 'guideline',
    url: 'https://iris.who.int/handle/10665/43411',
    year: 2007,
    note: 'Indispensable amino acid requirements (lysine 30 mg/kg, tryptophan 4 mg/kg per day).',
  },
  {
    id: 'ods-choline',
    title: 'Choline — Fact Sheet for Health Professionals',
    publisher: 'NIH Office of Dietary Supplements',
    kind: 'factsheet',
    url: 'https://ods.od.nih.gov/factsheets/Choline-HealthProfessional/',
    year: null,
    note: null,
  },
  ...[...usedRecords].sort((a, b) => a - b).map((fdcId) => {
    const r = compositionRecord(fdcId);
    return {
      id: compositionSourceId(fdcId),
      title: r.description,
      publisher: 'USDA Agricultural Research Service',
      kind: 'composition-table' as const,
      url: `https://fdc.nal.usda.gov/food-details/${fdcId}/nutrients`,
      year: DATASET_YEARS[r.dataset],
      note: `FoodData Central ${r.dataset === 'usda-fndds' ? 'FNDDS survey food' : 'SR Legacy food'}, FDC ID ${fdcId}. Public domain (CC0 1.0).`,
    };
  }),
];
const sourceIds = new Set(SOURCE_SEEDS.map((s) => s.id));
const sources: Source[] = [...SOURCE_SEEDS];
for (const s of extraSources) if (!sourceIds.has(s.id)) sources.push(s);

const legacyRelationships = relationships.length;
expandFoodGoals(foods, nutrients, concerns, relationships, sources);

const dataset: Dataset = {
  meta: {
    version: pkg.version,
    generatedAt: new Date().toISOString().slice(0, 10),
    deck: { file: deck.source.file, slides: deck.source.slideCount },
  },
  foods,
  nutrients,
  concerns,
  relationships,
  limits,
  pairings,
  medicines,
  diets,
  signals,
  sources,
};

// ───────────────────────────── validate & write ─────────────────────────────

const parsed = datasetSchema.safeParse(dataset);
if (!parsed.success) {
  console.error('Schema validation failed:');
  for (const issue of parsed.error.issues.slice(0, 40)) console.error(`  ${issue.path.join('.')}: ${issue.message}`);
  process.exit(1);
}
const issues = checkIntegrity(parsed.data, (p) => existsSync(resolve(root, 'public', p)));
if (issues.length) {
  console.error('Integrity check failed:');
  for (const i of issues) console.error(`  ${i.path}: ${i.message}`);
  process.exit(1);
}

for (const [label, slides] of unmappedLabels) {
  const catalog = catalogNames.get(norm(label.split(' · ')[0]!));
  warn(`unmapped deck label "${label}" (slides ${[...slides].join(', ')})${catalog ? ` — catalog food ${catalog} has this name` : ''}`);
}
if (warnings.length) {
  console.warn(`${warnings.length} warning(s):`);
  for (const w of warnings) console.warn(`  · ${w}`);
}

await mkdir(dirname(outPath), { recursive: true });
await writeFile(outPath, JSON.stringify(parsed.data) + '\n');

const perConcern = concerns.map((c) => relationships.filter((r) => r.concernId === c.id).length);
console.log(
  `dataset.json: ${foods.length} foods · ${nutrients.length} nutrients · ${concerns.length} concerns · ` +
    `${relationships.length} relationships (min ${Math.min(...perConcern)}, max ${Math.max(...perConcern)} per concern) · ` +
    `${limits.length} limits · ${pairings.length} pairings · ${medicines.length} medicines · ${diets.length} diets · ` +
    `${signals.length} signals · ${sources.length} sources`,
);
const measured = foods.filter((f) => f.composition && f.composition.match !== 'proxy');
console.log(
  `composition: ${foods.length - FOOD_SEEDS.length} catalog foods · ${measured.length} non-proxy USDA matches ` +
    `(+ ${foods.filter((f) => f.composition?.match === 'proxy').length} proxies, no measured links) · ` +
    `${foods.reduce((n, f) => n + f.nutrientEvidence.filter((e) => e.origin === 'composition').length, 0)} composition-backed food–nutrient pairs (including group tags) · ` +
    `${legacyRelationships} deck/curated relationships + ${relationships.length - legacyRelationships} food-goal rows`,
);
