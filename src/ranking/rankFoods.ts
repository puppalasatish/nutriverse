import type { DataIndex } from '../data/dataIndex.ts';
import type { EvidenceLevel, Food, Relationship, SourceRef } from '../data/schema.ts';
import type { ResolvedIntent, SearchMode } from '../search/types.ts';
import { foodCautions } from '../safety/foodCautions.ts';
import { passesFilters, type FoodFilters } from './filters.ts';

export const WEIGHTS = { concern: 0.4, nutrient: 0.25, evidence: 0.15, confidence: 0.1, cross: 0.1 } as const;

export const EVIDENCE_WEIGHT: Record<EvidenceLevel, number> = {
  guideline: 1,
  'nutrient-basis': 0.75,
  emerging: 0.55,
  traditional: 0.4,
};

export type Tier = 'primary' | 'secondary' | 'tertiary';

export interface FoodReason {
  /** The concern this reason belongs to; null for nutrient/food/signal modes. */
  concernId: string | null;
  text: string;
  evidence: EvidenceLevel;
  sourceRefs: SourceRef[];
}

export interface ScoreBreakdown {
  concern: number;
  nutrient: number;
  evidence: number;
  confidence: number;
  cross: number;
}

export interface RankedFood {
  food: Food;
  /** Weighted score, 0–1. */
  score: number;
  /** Score relative to the best result (best = 1) — drives size, glow and distance. */
  display: number;
  tier: Tier;
  rank: number;
  breakdown: ScoreBreakdown;
  /** Relevance per selected concern (only concerns where the food is linked). */
  perConcern: Record<string, number>;
  reasons: FoodReason[];
  /** Nutrient ids that explain the match, most relevant first. */
  nutrients: string[];
  caution: string | null;
  evidence: EvidenceLevel;
  /** Appears for two or more of the selected concerns. */
  shared: boolean;
  /** The user named this food in the query. */
  pinned: boolean;
}

export interface RankResult {
  mode: SearchMode;
  intent: ResolvedIntent;
  foods: RankedFood[];
  /** Candidates hidden by the active filters. */
  filteredOut: number;
  /** Nutrients to draw as constellation hubs, most connected first. */
  hubNutrients: string[];
}

const MAX_RESULTS = { concern: 24, nutrient: 20, food: 14, signal: 16 } as const;

const clamp01 = (n: number) => Math.max(0, Math.min(1, n));
const bestEvidence = (levels: EvidenceLevel[]): EvidenceLevel =>
  levels.reduce<EvidenceLevel>((best, l) => (EVIDENCE_WEIGHT[l] > EVIDENCE_WEIGHT[best] ? l : best), 'traditional');

function total(b: ScoreBreakdown): number {
  return (
    b.concern * WEIGHTS.concern +
    b.nutrient * WEIGHTS.nutrient +
    b.evidence * WEIGHTS.evidence +
    b.confidence * WEIGHTS.confidence +
    b.cross * WEIGHTS.cross
  );
}

/** Share of the target nutrients the food provides; 3 matches count as full marks. */
function nutrientOverlap(food: Food, rel: Relationship[] | null, target: string[]): { score: number; ids: string[] } {
  const own = new Set([...food.nutrients, ...(rel ?? []).flatMap((r) => r.nutrients)]);
  const ids = target.filter((n) => own.has(n));
  const fromRel = (rel ?? []).flatMap((r) => r.nutrients);
  const ordered = [...new Set([...fromRel, ...ids])];
  if (!target.length) return { score: fromRel.length ? 0.6 : 0, ids: ordered };
  return { score: clamp01(ids.length / Math.min(3, target.length)), ids: ordered };
}

function assignTiers(list: Omit<RankedFood, 'tier' | 'rank' | 'display'>[], relativeToRunnerUp = false): RankedFood[] {
  const sorted = [...list].sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.score - a.score);
  const top = sorted[0]?.score ?? 1;
  // Food mode: the focus food is always "1"; neighbours are scaled against the best neighbour.
  const runnerUp = relativeToRunnerUp ? (sorted[1]?.score ?? top) / 0.85 : top;
  return sorted.map((f, i) => {
    const base = i === 0 ? top : runnerUp;
    const display = base > 0 ? clamp01(f.score / base) : 0;
    const tier: Tier = i === 0 ? 'primary' : i <= 5 && display >= 0.6 ? 'secondary' : 'tertiary';
    return { ...f, display, tier, rank: i };
  });
}

function hubs(foods: RankedFood[], preferred: string[]): string[] {
  const count = new Map<string, number>();
  for (const f of foods.slice(0, 12)) for (const n of f.nutrients.slice(0, 3)) count.set(n, (count.get(n) ?? 0) + 1);
  const ranked = [...count.entries()].filter(([, c]) => c >= 2).sort((a, b) => b[1] - a[1]).map(([n]) => n);
  return [...new Set([...preferred.filter((p) => count.has(p)), ...ranked])].slice(0, 4);
}

function rankConcerns(index: DataIndex, intent: ResolvedIntent, filters: FoodFilters) {
  const concerns = intent.concernIds.map((id) => index.concerns.get(id)).filter((c) => c !== undefined);
  const target = [...new Set([...intent.nutrientIds, ...concerns.flatMap((c) => c.keyNutrients)])];
  const relsByFood = new Map<string, Relationship[]>();
  for (const c of concerns) {
    for (const r of index.relsByConcern.get(c.id) ?? []) relsByFood.set(r.foodId, [...(relsByFood.get(r.foodId) ?? []), r]);
  }
  const relatedConcernIds = concerns.length === 1 ? concerns[0]!.related : [];
  let filteredOut = 0;
  const out: Omit<RankedFood, 'tier' | 'rank' | 'display'>[] = [];
  for (const [foodId, rels] of relsByFood) {
    const food = index.foods.get(foodId);
    if (!food) continue;
    if (intent.requireNutrientMatch && !intent.nutrientIds.some(id => food.nutrients.includes(id))) continue;
    const cautions = foodCautions(food, intent.concernIds);
    if (!passesFilters(food, filters) || cautions.some(c => c.action === 'omit')) {
      filteredOut++;
      continue;
    }
    const perConcern: Record<string, number> = {};
    for (const r of rels) perConcern[r.concernId] = Math.max(perConcern[r.concernId] ?? 0, r.relevanceScore);
    const values = concerns.map((c) => perConcern[c.id] ?? 0);
    const max = Math.max(...values);
    const mean = values.reduce((a, b) => a + b, 0) / values.length;
    const linked = values.filter((v) => v >= 0.5).length;
    const nut = nutrientOverlap(food, rels, target);
    let cross: number;
    if (concerns.length > 1) cross = (linked - 1) / (concerns.length - 1);
    else {
      const alsoHelps = relatedConcernIds.filter((id) =>
        (index.relsByFood.get(foodId) ?? []).some((r) => r.concernId === id && r.relevanceScore >= 0.6),
      ).length;
      cross = clamp01(alsoHelps / 2);
    }
    const evidence = bestEvidence(rels.map((r) => r.evidenceLevel));
    const breakdown: ScoreBreakdown = {
      concern: concerns.length > 1 ? 0.7 * max + 0.3 * mean : max,
      nutrient: nut.score,
      evidence: EVIDENCE_WEIGHT[evidence],
      confidence: food.datasetConfidence,
      cross: clamp01(cross),
    };
    const pinned = intent.foodIds.includes(foodId);
    const reasons: FoodReason[] = [...rels]
      .sort((a, b) => b.relevanceScore - a.relevanceScore)
      .map((r) => ({ concernId: r.concernId, text: r.reason, evidence: r.evidenceLevel, sourceRefs: [
        ...r.sourceRefs, ...cautions.map(({ sourceId }) => ({ sourceId })),
      ] }));
    out.push({
      food,
      score: total(breakdown),
      breakdown,
      perConcern,
      reasons,
      nutrients: intent.requireNutrientMatch
        ? [...new Set([...intent.nutrientIds.filter(id => food.nutrients.includes(id)), ...nut.ids])]
        : nut.ids,
      caution: [...new Set([...cautions.map(c => c.message), ...rels.flatMap(r => r.caution ? [r.caution] : [])])].join(' ') || null,
      evidence,
      shared: concerns.length > 1 && linked >= 2,
      pinned,
    });
  }
  const foods = assignTiers(out).slice(0, MAX_RESULTS.concern);
  return { foods, filteredOut, hubNutrients: hubs(foods, target) };
}

function rankNutrientFoods(
  index: DataIndex,
  concernIds: readonly string[],
  nutrientIds: string[],
  filters: FoodFilters,
  extraFoodIds: string[] = [],
  reasonFor: (food: Food, ids: string[]) => string,
) {
  const lists = nutrientIds.map((id) => index.nutrients.get(id)).filter((n) => n !== undefined);
  const positions = new Map<string, number[]>();
  lists.forEach((n) => n.foodIds.forEach((f, i) => positions.set(f, [...(positions.get(f) ?? []), 1 - (i / Math.max(1, n.foodIds.length)) * 0.5])));
  extraFoodIds.forEach((f, i) => positions.set(f, [...(positions.get(f) ?? []), 1 - (i / Math.max(1, extraFoodIds.length)) * 0.4]));
  let filteredOut = 0;
  const out: Omit<RankedFood, 'tier' | 'rank' | 'display'>[] = [];
  for (const [foodId, pos] of positions) {
    const food = index.foods.get(foodId);
    if (!food) continue;
    const cautions = foodCautions(food, concernIds);
    if (!passesFilters(food, filters) || cautions.some(c => c.action === 'omit')) {
      filteredOut++;
      continue;
    }
    const has = nutrientIds.filter((n) => food.nutrients.includes(n) || index.nutrients.get(n)?.foodIds.includes(foodId));
    const breakdown: ScoreBreakdown = {
      concern: Math.max(...pos),
      nutrient: nutrientIds.length ? has.length / nutrientIds.length : 0.6,
      evidence: EVIDENCE_WEIGHT['nutrient-basis'],
      confidence: food.datasetConfidence,
      cross: clamp01((pos.length - 1) / Math.max(1, nutrientIds.length - 1 || 1)),
    };
    const pairRefs = food.nutrientEvidence.filter(e => has.includes(e.nutrientId)).map(e =>
      e.slide ? { sourceId: e.sourceId, slide: e.slide } : { sourceId: e.sourceId });
    const sourceRefs = pairRefs.length ? pairRefs : [...food.sourceRefs.slice(0, 1), ...lists.flatMap(n => n.sourceRefs).slice(0, 2)];
    out.push({
      food,
      score: total(breakdown),
      breakdown,
      perConcern: {},
      reasons: [{ concernId: null, text: reasonFor(food, has), evidence: 'nutrient-basis', sourceRefs: [...sourceRefs, ...cautions.map(c => ({ sourceId: c.sourceId }))] }],
      nutrients: [...new Set([...has, ...food.nutrients])],
      caution: cautions.map(c => c.message).join(' ') || null,
      evidence: 'nutrient-basis',
      shared: has.length >= 2,
      pinned: false,
    });
  }
  return { out, filteredOut };
}

/**
 * Deterministic, explainable ranking. AI only decides WHICH concepts the user
 * means; the curated dataset alone decides which foods can appear and where.
 */
export function rankFoods(index: DataIndex, intent: ResolvedIntent, filters: FoodFilters): RankResult {
  const empty: RankResult = { mode: intent.mode, intent, foods: [], filteredOut: 0, hubNutrients: [] };

  if (intent.mode === 'concern') return { mode: 'concern', intent, ...rankConcerns(index, intent, filters) };

  if (intent.mode === 'nutrient') {
    const names = (ids: string[]) => ids.map((id) => index.nutrients.get(id)?.name ?? id);
    const { out, filteredOut } = rankNutrientFoods(index, intent.concernIds, intent.nutrientIds, filters, [], (_food, has) =>
      `Listed for ${names(has).join(' and ')}. See the food card for its preparation, reference portion and sources.`);
    const foods = assignTiers(out).slice(0, MAX_RESULTS.nutrient);
    return { mode: 'nutrient', intent, foods, filteredOut, hubNutrients: intent.nutrientIds };
  }

  if (intent.mode === 'signal') {
    const signals = intent.signalIds.map((id) => index.signals.get(id)).filter((s) => s !== undefined);
    const nutrientIds = [...new Set(signals.map((s) => s.nutrientId).filter((n): n is string => Boolean(n)))];
    const extra = signals.flatMap((s) => s.foodIds);
    const { out, filteredOut } = rankNutrientFoods(index, intent.concernIds, nutrientIds, filters, extra, (_food, has) => {
      const n = index.nutrients.get(has[0] ?? nutrientIds[0] ?? '');
      return n ? `Provides ${n.name}, a nutrient linked to these signs — they can have many other causes.` : `${signals[0]?.fix ?? 'A food often suggested for this sign.'}`;
    });
    const foods = assignTiers(out).slice(0, MAX_RESULTS.signal);
    return { mode: 'signal', intent, foods, filteredOut, hubNutrients: nutrientIds };
  }

  if (intent.mode === 'food') {
    const focus = index.foods.get(intent.foodIds[0] ?? '');
    if (!focus) return empty;
    const focusConcerns = new Set((index.relsByFood.get(focus.id) ?? []).filter((r) => r.relevanceScore >= 0.6).map((r) => r.concernId));
    const focusNutrients = new Set(focus.nutrients);
    let filteredOut = 0;
    const out: Omit<RankedFood, 'tier' | 'rank' | 'display'>[] = [];
    for (const food of index.data.foods) {
      const isFocus = food.id === focus.id;
      if (!isFocus && !passesFilters(food, filters)) {
        filteredOut++;
        continue;
      }
      const shared = food.nutrients.filter((n) => focusNutrients.has(n));
      const union = new Set([...food.nutrients, ...focus.nutrients]).size || 1;
      const concernsShared = (index.relsByFood.get(food.id) ?? []).filter((r) => r.relevanceScore >= 0.6 && focusConcerns.has(r.concernId));
      const jaccard = shared.length / union;
      const concernOverlap = focusConcerns.size ? new Set(concernsShared.map((r) => r.concernId)).size / focusConcerns.size : 0;
      if (!isFocus && jaccard < 0.2 && concernOverlap < 0.25) continue;
      const breakdown: ScoreBreakdown = isFocus
        ? { concern: 1, nutrient: 1, evidence: 1, confidence: food.datasetConfidence, cross: 1 }
        : {
            concern: concernOverlap,
            nutrient: clamp01(jaccard * 1.6),
            evidence: EVIDENCE_WEIGHT['nutrient-basis'],
            confidence: food.datasetConfidence,
            cross: food.group === focus.group ? 0.6 : 0.3,
          };
      const sharedNames = shared.slice(0, 3).map((n) => index.nutrients.get(n)?.shortName ?? n);
      out.push({
        food,
        score: total(breakdown),
        breakdown,
        perConcern: {},
        reasons: [
          {
            concernId: null,
            text: isFocus ? food.tagline : sharedNames.length ? `Like ${focus.name}, it brings ${sharedNames.join(', ')}.` : `Often chosen for the same goals as ${focus.name}.`,
            evidence: 'nutrient-basis',
            sourceRefs: food.sourceRefs.slice(0, 1),
          },
        ],
        nutrients: isFocus ? food.nutrients : shared,
        caution: null,
        evidence: 'nutrient-basis',
        shared: false,
        pinned: isFocus,
      });
    }
    const foods = assignTiers(out, true).slice(0, MAX_RESULTS.food);
    return { mode: 'food', intent, foods, filteredOut, hubNutrients: focus.nutrients.slice(0, 3) };
  }

  return empty;
}
