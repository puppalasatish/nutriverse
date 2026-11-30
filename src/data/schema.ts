import { z } from 'zod';

export const DIETS = ['veg', 'egg', 'non-veg'] as const;
export const FOOD_GROUPS = [
  'fruit',
  'vegetable',
  'nuts-seeds',
  'pulses-grains',
  'dairy',
  'non-veg',
  'kitchen',
  'drinks',
] as const;
export const CATEGORIES = [
  'nuts',
  'dry-fruits',
  'fruits',
  'vegetables',
  'greens',
  'pulses',
  'grains',
  'dairy',
  'eggs',
  'fish',
  'seafood',
  'meat',
  'spices',
  'herbs',
  'oils',
  'seeds',
  'drinks',
  'dishes',
] as const;
export const ALLERGENS = [
  'tree-nuts',
  'peanuts',
  'milk',
  'egg',
  'fish',
  'shellfish',
  'soy',
  'gluten',
  'sesame',
  'mustard',
] as const;
/**
 * guideline      public-health guidance (ICMR-NIN, WHO, NHS, NIH) supports the link
 * nutrient-basis the food is a documented source of a nutrient with a known role
 * emerging       small or early studies only
 * traditional    common household practice; little clinical evidence
 */
export const EVIDENCE_LEVELS = ['guideline', 'nutrient-basis', 'emerging', 'traditional'] as const;
export const CONCERN_KINDS = [
  'wellness',
  'symptom',
  'condition',
  'womens-health',
  'life-stage',
  'goal',
  'organ',
] as const;
export const RELATIONSHIP_ORIGINS = ['deck-board', 'deck-tile', 'curated', 'nutrient'] as const;
export const SOURCE_KINDS = [
  'deck',
  'guideline',
  'composition-table',
  'factsheet',
  'condition-guide',
  'medicine-guide',
  'product-page',
  'helpline',
  'reference',
] as const;
export const ESCALATION_LEVELS = ['see-doctor', 'urgent', 'emergency'] as const;

const id = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'ids are kebab-case');
const score = z.number().min(0).max(1);
const text = z.string().trim().min(1);

export const sourceRefSchema = z.object({
  sourceId: id,
  slide: z.number().int().positive().optional(),
  note: text.optional(),
});

export const imageSchema = z.object({
  /** Public path without the size suffix: `${base}-${size}.webp`. */
  base: text,
  sizes: z.array(z.number().int().positive()).min(1),
  /** Dominant colour of the photo, used for the halo/glow. */
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  alt: text,
});

/**
 * Where a food↔nutrient link comes from.
 * composition  a food-specific record in a composition table (e.g. one USDA
 *              SR Legacy item) meets the nutrient's threshold — sourceId
 *              resolves to that exact record and `amount` is its measured value
 * deck         listed on a deck nutrient board or named in the deck's food text
 * curated      added by hand for a food the deck pictures without a decoded slide
 */
export const NUTRIENT_EVIDENCE_ORIGINS = ['composition', 'deck', 'curated'] as const;
/** EU-style claim levels: source ≈ 15% of the reference value per 100 g, high ≈ twice that. */
export const NUTRIENT_LEVELS = ['source', 'high'] as const;
export const COMPOSITION_MATCHES = ['exact', 'close', 'proxy'] as const;

export const nutrientEvidenceSchema = z.object({
  nutrientId: id,
  origin: z.enum(NUTRIENT_EVIDENCE_ORIGINS),
  /** For composition this is the per-record source (e.g. usda-fdc-168462). */
  sourceId: id,
  slide: z.number().int().positive().optional(),
  amount: z.number().nonnegative().nullable(),
  unit: text.nullable(),
  /** Basis of `amount`, e.g. "100 g". */
  per: text.nullable(),
  /** `amount` as a percentage of the nutrient's reference value. */
  percentReference: z.number().nonnegative().nullable(),
  level: z.enum(NUTRIENT_LEVELS).nullable(),
  note: text.nullable(),
});

export const foodCompositionSchema = z.object({
  /** Per-record source id, e.g. usda-fdc-168462. */
  sourceId: id,
  /** The composition table's own record id (FDC ID for USDA). */
  recordId: text,
  description: text,
  /** exact = same food · close = same food, different form/variety · proxy = nearest analysed relative. */
  match: z.enum(COMPOSITION_MATCHES),
  /** How the analysed record differs from the food as usually eaten in India, if it does. */
  note: text.nullable(),
});

export const foodSchema = z.object({
  id,
  name: text,
  localNames: z.array(text),
  alternateNames: z.array(text),
  categories: z.array(z.enum(CATEGORIES)).min(1),
  group: z.enum(FOOD_GROUPS),
  diet: z.enum(DIETS),
  tagline: text,
  image: imageSchema.nullable(),
  serving: text,
  calories: z.number().nonnegative().nullable(),
  highlights: z.array(z.object({ value: text, label: text })),
  nutrients: z.array(id),
  /** One entry per (nutrient, origin); every id in `nutrients` has at least one. */
  nutrientEvidence: z.array(nutrientEvidenceSchema),
  composition: foodCompositionSchema.nullable(),
  benefits: z.array(text).min(1),
  preparationTips: z.array(text),
  cautionConditions: z.array(text).min(1, 'every food needs at least one caution'),
  allergens: z.array(z.enum(ALLERGENS)),
  sourceRefs: z.array(sourceRefSchema).min(1),
  datasetConfidence: score,
  featured: z.boolean(),
});

export const nutrientSchema = z.object({
  id,
  name: text,
  shortName: text,
  kind: z.enum(['macro', 'vitamin', 'mineral', 'compound', 'other']),
  aliases: z.array(text),
  functions: z.array(text).min(1),
  dailyNeed: text.nullable(),
  /** Caveat shown with the nutrient (e.g. B12 in plant foods, ALA vs EPA/DHA). */
  qualifier: text.nullable(),
  /** Human-readable rule a composition value must meet to link a food. */
  threshold: text.nullable(),
  color: z.string().regex(/^#[0-9a-f]{6}$/i),
  foodIds: z.array(id),
  sourceRefs: z.array(sourceRefSchema).min(1),
});

export const escalationRuleSchema = z.object({ level: z.enum(ESCALATION_LEVELS), text });

export const concernSchema = z.object({
  id,
  name: text,
  headline: text,
  kind: z.enum(CONCERN_KINDS),
  /** Distinguishes additional food-planning topics from the original health topics. */
  planningBasis: z.enum(['ingredient', 'nutrient-role', 'condition-guidance']).optional(),
  icon: text,
  aliases: z.array(text).min(1),
  description: text,
  notice: text.nullable(),
  keyNutrients: z.array(id),
  avoidOrLimit: z.array(z.object({ limitId: id, note: text.nullable() })),
  lifestyleTips: z.array(text),
  escalationRules: z.array(escalationRuleSchema),
  /** Short, cited notes from public-health sources (NHS, WHO, ICMR-NIN…). */
  guidance: z.array(z.object({ kind: z.enum(['note', 'seek-care']), text, sourceId: id })),
  /** Blood tests worth asking a doctor about (deck slide 72). */
  labTests: z.array(text),
  medicineIds: z.array(id),
  related: z.array(id),
  chip: z.boolean(),
  sourceRefs: z.array(sourceRefSchema).min(1),
});

export const relationshipSchema = z.object({
  foodId: id,
  concernId: id,
  relevanceScore: score,
  reason: text,
  nutrients: z.array(id),
  evidenceLevel: z.enum(EVIDENCE_LEVELS),
  caution: text.nullable(),
  origin: z.enum(RELATIONSHIP_ORIGINS),
  sourceRefs: z.array(sourceRefSchema).min(1),
});

export const limitSchema = z.object({
  id,
  name: text,
  aliases: z.array(text),
  image: imageSchema.nullable(),
  why: text,
  sourceRefs: z.array(sourceRefSchema).min(1),
});

export const pairingSchema = z.object({
  id,
  title: text,
  foodIds: z.array(id).min(2),
  nutrientIds: z.array(id),
  note: text,
  sourceRefs: z.array(sourceRefSchema).min(1),
});

export const MEDICINE_ACCESS = ['otc', 'prescription'] as const;
export const MEDICINE_GROUPS = [
  'pain-fever',
  'cold-flu',
  'allergy',
  'cough-throat',
  'acidity-gas',
  'loose-motions',
  'constipation',
  'muscle-pain',
  'headache-balm',
  'supplement',
] as const;

export const medicineSchema = z.object({
  id,
  brand: text,
  otherNames: z.array(text),
  group: z.enum(MEDICINE_GROUPS),
  form: text,
  activeIngredients: z.array(z.object({ name: text, strength: text.nullable() })).min(1),
  /** Normalised ingredient ids used by the duplicate-ingredient checker. */
  ingredientKeys: z.array(id).min(1),
  usedFor: z.array(text).min(1),
  /**
   * otc        = listed as over-the-counter by a major Indian e-pharmacy
   * prescription = listed as prescription-required; not an OTC recommendation
   */
  access: z.enum(MEDICINE_ACCESS),
  status: text,
  drowsy: z.boolean(),
  cautions: z.array(text).min(1),
  avoidIf: z.array(text),
  kidsNote: text.nullable(),
  pregnancyNote: text.nullable(),
  verificationNote: text.nullable(),
  relatedConcernIds: z.array(id),
  sourceRefs: z.array(sourceRefSchema).min(1),
});

export const DIET_STANCES = ['recommended', 'situational', 'supervised', 'avoid'] as const;

export const dietPlanSchema = z.object({
  id,
  name: text,
  eyebrow: text,
  summary: text,
  rule: text,
  stance: z.enum(DIET_STANCES),
  goodForLabel: text,
  goodFor: z.array(text).min(1),
  avoidLabel: text,
  avoidIf: z.array(text).min(1),
  verdict: text,
  bestFor: text,
  foodIds: z.array(id),
  limitIds: z.array(id),
  concernIds: z.array(id),
  sourceRefs: z.array(sourceRefSchema).min(1),
});

export const signalSchema = z.object({
  id,
  title: text,
  kind: z.enum(['low', 'excess']),
  nutrientId: id.nullable(),
  limitId: id.nullable(),
  signs: z.array(text).min(1),
  phrases: z.array(text),
  fix: text,
  foodIds: z.array(id),
  sourceRefs: z.array(sourceRefSchema).min(1),
});

export const sourceSchema = z.object({
  id,
  title: text,
  publisher: text,
  kind: z.enum(SOURCE_KINDS),
  url: z.url().nullable(),
  year: z.number().int().nullable(),
  note: text.nullable(),
});

export const datasetSchema = z.object({
  meta: z.object({
    version: text,
    generatedAt: text,
    deck: z.object({ file: text, slides: z.number().int().positive() }),
  }),
  foods: z.array(foodSchema).min(1),
  nutrients: z.array(nutrientSchema).min(1),
  concerns: z.array(concernSchema).min(1),
  relationships: z.array(relationshipSchema).min(1),
  limits: z.array(limitSchema),
  pairings: z.array(pairingSchema),
  medicines: z.array(medicineSchema),
  diets: z.array(dietPlanSchema),
  signals: z.array(signalSchema),
  sources: z.array(sourceSchema).min(1),
});

export type Diet = (typeof DIETS)[number];
export type FoodGroup = (typeof FOOD_GROUPS)[number];
export type Category = (typeof CATEGORIES)[number];
export type Allergen = (typeof ALLERGENS)[number];
export type EvidenceLevel = (typeof EVIDENCE_LEVELS)[number];
export type ConcernKind = (typeof CONCERN_KINDS)[number];
export type SourceRef = z.infer<typeof sourceRefSchema>;
export type FoodImage = z.infer<typeof imageSchema>;
export type Food = z.infer<typeof foodSchema>;
export type NutrientEvidence = z.infer<typeof nutrientEvidenceSchema>;
export type FoodComposition = z.infer<typeof foodCompositionSchema>;
export type Nutrient = z.infer<typeof nutrientSchema>;
export type Concern = z.infer<typeof concernSchema>;
export type EscalationRule = z.infer<typeof escalationRuleSchema>;
export type Relationship = z.infer<typeof relationshipSchema>;
export type Limit = z.infer<typeof limitSchema>;
export type Pairing = z.infer<typeof pairingSchema>;
export type Medicine = z.infer<typeof medicineSchema>;
export type MedicineGroup = (typeof MEDICINE_GROUPS)[number];
export type DietPlan = z.infer<typeof dietPlanSchema>;
export type Signal = z.infer<typeof signalSchema>;
export type Source = z.infer<typeof sourceSchema>;
export type Dataset = z.infer<typeof datasetSchema>;

export interface IntegrityIssue {
  path: string;
  message: string;
}

/**
 * Cross-entity checks that a per-record schema cannot express. Returns an
 * empty list for a healthy dataset. `imageExists` lets the Node validator
 * check files on disk while tests can stub it.
 */
export function checkIntegrity(
  data: Dataset,
  imageExists: (publicPath: string) => boolean = () => true,
): IntegrityIssue[] {
  const issues: IntegrityIssue[] = [];
  const add = (path: string, message: string) => issues.push({ path, message });

  const indexOf = <T extends { id: string }>(name: string, items: T[]) => {
    const ids = new Set<string>();
    for (const item of items) {
      if (ids.has(item.id)) add(`${name}.${item.id}`, `duplicate ${name} id`);
      ids.add(item.id);
    }
    return ids;
  };
  const foods = indexOf('foods', data.foods);
  const nutrients = indexOf('nutrients', data.nutrients);
  const concerns = indexOf('concerns', data.concerns);
  const limits = indexOf('limits', data.limits);
  const medicines = indexOf('medicines', data.medicines);
  const sources = indexOf('sources', data.sources);
  indexOf('pairings', data.pairings);
  indexOf('diets', data.diets);
  indexOf('signals', data.signals);

  const refs = (path: string, list: SourceRef[]) => {
    for (const r of list) {
      if (!sources.has(r.sourceId)) add(path, `unknown source "${r.sourceId}"`);
      if (r.slide !== undefined && (r.sourceId !== 'deck' || r.slide > data.meta.deck.slides)) {
        add(path, `invalid deck slide reference ${r.sourceId}:${r.slide}`);
      }
    }
  };
  const known = (path: string, set: Set<string>, values: string[], kind: string) => {
    for (const v of values) if (!set.has(v)) add(path, `unknown ${kind} "${v}"`);
  };
  const image = (path: string, img: FoodImage | null) => {
    if (!img) return;
    for (const size of img.sizes) {
      const file = `${img.base}-${size}.webp`;
      if (!imageExists(file)) add(path, `missing image ${file}`);
    }
  };

  for (const f of data.foods) {
    known(`foods.${f.id}`, nutrients, f.nutrients, 'nutrient');
    for (const nutrientId of f.nutrients) {
      if (data.nutrients.find((n) => n.id === nutrientId)?.foodIds.includes(f.id) === false) {
        add(`foods.${f.id}`, `nutrient link "${nutrientId}" is missing its reciprocal food reference`);
      }
    }
    refs(`foods.${f.id}`, f.sourceRefs);
    image(`foods.${f.id}`, f.image);
    if (f.composition && !sources.has(f.composition.sourceId)) {
      add(`foods.${f.id}`, `unknown composition source "${f.composition.sourceId}"`);
    }
    const evidenced = new Set(f.nutrientEvidence.map((e) => e.nutrientId));
    for (const nutrientId of f.nutrients) {
      if (!evidenced.has(nutrientId)) add(`foods.${f.id}`, `nutrient link "${nutrientId}" has no evidence entry`);
    }
    for (const e of f.nutrientEvidence) {
      const path = `foods.${f.id}.nutrientEvidence.${e.nutrientId}`;
      if (!f.nutrients.includes(e.nutrientId)) add(path, 'evidence for a nutrient the food does not list');
      if (!sources.has(e.sourceId)) add(path, `unknown source "${e.sourceId}"`);
      if (e.origin === 'deck' && e.sourceId !== 'deck') add(path, 'deck evidence must cite the deck');
      if (e.origin === 'composition' && e.sourceId !== f.composition?.sourceId) {
        add(path, 'composition evidence must cite the food’s own composition record');
      }
    }
  }
  for (const n of data.nutrients) {
    known(`nutrients.${n.id}`, foods, n.foodIds, 'food');
    for (const foodId of n.foodIds) {
      if (data.foods.find((f) => f.id === foodId)?.nutrients.includes(n.id) === false) {
        add(`nutrients.${n.id}`, `food link "${foodId}" is missing its reciprocal nutrient reference`);
      }
    }
    refs(`nutrients.${n.id}`, n.sourceRefs);
  }
  for (const c of data.concerns) {
    const path = `concerns.${c.id}`;
    known(path, nutrients, c.keyNutrients, 'nutrient');
    known(path, limits, c.avoidOrLimit.map((l) => l.limitId), 'limit');
    known(path, medicines, c.medicineIds, 'medicine');
    known(path, concerns, c.related, 'concern');
    refs(path, c.sourceRefs);
    refs(path, c.guidance);
    if ((c.kind === 'symptom' || c.kind === 'condition') && c.escalationRules.length === 0) {
      add(path, 'symptoms and conditions need escalation rules');
    }
    if (!data.relationships.some((r) => r.concernId === c.id)) add(path, 'concern has no foods');
  }
  const pairs = new Set<string>();
  for (const r of data.relationships) {
    const path = `relationships.${r.concernId}/${r.foodId}`;
    if (!foods.has(r.foodId)) add(path, `unknown food "${r.foodId}"`);
    if (!concerns.has(r.concernId)) add(path, `unknown concern "${r.concernId}"`);
    known(path, nutrients, r.nutrients, 'nutrient');
    refs(path, r.sourceRefs);
    const key = `${r.concernId}/${r.foodId}`;
    if (pairs.has(key)) add(path, 'duplicate relationship');
    pairs.add(key);
  }
  for (const l of data.limits) {
    refs(`limits.${l.id}`, l.sourceRefs);
    image(`limits.${l.id}`, l.image);
  }
  for (const p of data.pairings) {
    known(`pairings.${p.id}`, foods, p.foodIds, 'food');
    known(`pairings.${p.id}`, nutrients, p.nutrientIds, 'nutrient');
    refs(`pairings.${p.id}`, p.sourceRefs);
  }
  for (const m of data.medicines) {
    known(`medicines.${m.id}`, concerns, m.relatedConcernIds, 'concern');
    refs(`medicines.${m.id}`, m.sourceRefs);
  }
  for (const d of data.diets) {
    const path = `diets.${d.id}`;
    known(path, foods, d.foodIds, 'food');
    known(path, limits, d.limitIds, 'limit');
    known(path, concerns, d.concernIds, 'concern');
    refs(path, d.sourceRefs);
  }
  for (const s of data.signals) {
    const path = `signals.${s.id}`;
    if (s.nutrientId) known(path, nutrients, [s.nutrientId], 'nutrient');
    if (s.limitId) known(path, limits, [s.limitId], 'limit');
    if (!s.nutrientId && !s.limitId) add(path, 'signal needs a nutrient or a limit');
    known(path, foods, s.foodIds, 'food');
    refs(path, s.sourceRefs);
  }
  return issues;
}
