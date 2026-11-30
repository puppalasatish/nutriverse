import type { DataIndex } from '../data/dataIndex.ts';
import type { Allergen, Concern, EvidenceLevel, Food, FoodGroup, Limit, Nutrient } from '../data/schema.ts';
import { passesFilters, type DietFilter, type FoodFilters } from '../ranking/filters.ts';
import { rankFoods, type RankedFood } from '../ranking/rankFoods.ts';
import { normalize } from '../search/normalize.ts';
import type { ResolvedIntent } from '../search/types.ts';
import { normalizeAnchor, periodDays, periodLabel, type CalendarDay, type PlanPeriod } from './calendar.ts';

export { WEEK_DAYS, WEEK_DAY_NAMES, type PlanPeriod } from './calendar.ts';

/** Picker sentinels for "nothing specific": they never reach the ranking as catalogue IDs. */
export const GENERAL_GOAL_ID = 'no-specific-issue';
export const GENERAL_NUTRIENT_ID = 'balanced-mix';
export const MAX_PLAN_CHOICES = 3;

/** Foods tracked on a weekly checklist, and the size of the monthly rotation. */
export const WEEK_ITEMS = 10;
export const MONTH_POOL = 21;
export const FOODS_PER_DAY = 3;

export interface PlannerChoice {
  concernIds: string[];
  nutrientIds: string[];
  diet: DietFilter;
  excludeAllergens: Allergen[];
  period: PlanPeriod;
}

export const DEFAULT_CHOICE: PlannerChoice = { concernIds: [], nutrientIds: [], diet: 'all', excludeAllergens: [], period: 'week' };

export interface PlanItem {
  food: Food;
  reason: string;
  nutrientIds: string[];
  evidence: EvidenceLevel;
  /** Cautions that mention one of the selected goals; shown first and the food is ranked lower. */
  checkFirst: string[];
  /** Every other curated caution for the food. */
  cautions: string[];
}

export interface PlanDay extends CalendarDay {
  /** 0-based position in the period. */
  index: number;
  foodIds: string[];
}

export type PlanMode = 'general' | 'concern' | 'nutrient';

export interface FoodPlan {
  /** Stable identity of the choices (excluding the period) for saved ticks. */
  key: string;
  mode: PlanMode;
  period: PlanPeriod;
  /** Monday `YYYY-MM-DD` for a week, `YYYY-MM` for a month. */
  anchor: string;
  /** "3 - 9 Feb 2025" or "February 2024". */
  periodLabel: string;
  title: string;
  focusLabel: string;
  concerns: Concern[];
  nutrients: Nutrient[];
  /** Weekly rows, or the monthly rotation pool, best first. */
  items: PlanItem[];
  days: PlanDay[];
  /** Matching foods hidden by the diet or allergen choices. */
  filteredOut: number;
  notices: string[];
  whenToGetHelp: { level: string; text: string }[];
  limits: Limit[];
  sourceIds: string[];
}

const unique = <T,>(list: T[]) => [...new Set(list)];

export const realConcernIds = (ids: string[]) => ids.filter((id) => id !== GENERAL_GOAL_ID);
export const realNutrientIds = (ids: string[]) => ids.filter((id) => id !== GENERAL_NUTRIENT_ID);

const GENERAL_REQUEST =
  /^(?:(?:i am|i have|we are|we have) )?(?:just |mostly |all |really )?(?:no(?:thing)?(?: specific| particular| real| major| big)?(?: health| medical)? (?:issues?|problems?|concerns?|complaints?|conditions?|goals?)|none|nothing(?: specific| in particular| really)?|no specific (?:issue|goal|need)s?|general(?:ly)?(?: health| healthy| wellness| wellbeing| well being| nutrition| diet| eating| fitness| purpose)?|overall (?:health|wellness|wellbeing|nutrition)|(?:fit and )?(?:healthy|fine|okay|ok|well)(?: eating| diet| and fit)?|balanced(?: diet| nutrition| eating| meals?| mix)?|(?:stay|staying|keep|keeping) (?:healthy|fit|well)|any(?:thing)?(?: nutrients?)?|all(?: nutrients)?|everything)$/;

/**
 * "no issues", "general", "I'm healthy", "nothing specific"... These have no
 * catalogue match, so they open a balanced, general plan instead of an empty search.
 */
export function isGeneralRequest(text: string): boolean {
  const t = normalize(text);
  return t.length > 0 && t.length <= 60 && GENERAL_REQUEST.test(t);
}

export function planKey(choice: PlannerChoice): string {
  const sorted = (ids: string[]) => [...ids].sort().join('+') || '-';
  return [
    'v1',
    `c:${sorted(realConcernIds(choice.concernIds))}`,
    `n:${sorted(realNutrientIds(choice.nutrientIds))}`,
    `d:${choice.diet}`,
    `a:${sorted(choice.excludeAllergens)}`,
  ].join('|');
}

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Words that identify a goal inside free-text cautions ("Kidney disease: ...", "Diabetes: ..."). */
function concernTerms(concern: Concern): RegExp[] {
  const terms = unique([concern.name, ...concern.aliases].map((t) => normalize(t)).filter((t) => t.length >= 4 && /[a-z]/.test(t)));
  return terms.map((t) => new RegExp(`(?:^|[^\\p{L}\\p{N}])${escapeRe(t)}`, 'u'));
}

/**
 * The ranking's own caution is already specific to the chosen goals, so it always
 * leads; curated food cautions join it when they name one of those goals.
 */
function splitCautions(food: Food, rankedCaution: string | null, concerns: Concern[]): { checkFirst: string[]; cautions: string[] } {
  const patterns = concerns.flatMap(concernTerms);
  const matched = food.cautionConditions.filter((c) => {
    const text = normalize(c);
    return patterns.some((re) => re.test(text));
  });
  const checkFirst = unique([...(rankedCaution ? [rankedCaution] : []), ...matched]);
  return { checkFirst, cautions: food.cautionConditions.filter((c) => !checkFirst.includes(c)) };
}

/** Keeps the ranked order but stops one food group from crowding out the rest. */
export function pickDiverse<T extends { food: Food }>(ranked: T[], count: number, perGroup: number): T[] {
  const chosen = new Set<T>();
  const used = new Map<FoodGroup, number>();
  for (const item of ranked) {
    if (chosen.size >= count) break;
    const n = used.get(item.food.group) ?? 0;
    if (n >= perGroup) continue;
    chosen.add(item);
    used.set(item.food.group, n + 1);
  }
  for (const item of ranked) {
    if (chosen.size >= count) break;
    chosen.add(item);
  }
  return ranked.filter((item) => chosen.has(item));
}

/** Balanced order for a no-goal plan: vegetables and pulses first, kitchen staples and drinks last. */
const GENERAL_GROUP_ORDER: FoodGroup[] = ['vegetable', 'pulses-grains', 'fruit', 'nuts-seeds', 'dairy', 'non-veg', 'kitchen', 'drinks'];

const SEASONING_CATEGORIES = new Set(['oils', 'spices', 'herbs']);
const NOT_ROUTINE = /\b(?:ors|oral rehydration|electrolyte|supplements?|capsules?|tablets?|sachets?|liver|ghee|butter|oils?|lard|margarine|vanaspati|dalda|salt|sugar|jaggery|gur|honey|syrup)\b/;

/**
 * A general checklist lists everyday foods eaten on their own. It leaves out
 * medical drinks such as ORS, supplements, and cooking fats, seasonings and
 * sweeteners, which are ingredients rather than foods to tick off.
 */
export function isRoutineFood(food: Food): boolean {
  if (food.group === 'kitchen') return false;
  if (food.categories.some((c) => SEASONING_CATEGORIES.has(c)) && !food.categories.includes('drinks')) return false;
  const words = normalize(`${food.id.replace(/-/g, ' ')} ${food.name}`);
  return !NOT_ROUTINE.test(words);
}

function generalCandidates(index: DataIndex, filters: FoodFilters): { foods: Food[]; filteredOut: number } {
  let filteredOut = 0;
  const scored: { food: Food; score: number }[] = [];
  for (const food of index.data.foods) {
    if (!isRoutineFood(food)) continue;
    if (!passesFilters(food, filters)) {
      filteredOut++;
      continue;
    }
    const strongLinks = (index.relsByFood.get(food.id) ?? []).filter((r) => r.relevanceScore >= 0.6).length;
    const score =
      0.45 * Math.min(1, food.nutrients.length / 6) + 0.25 * Math.min(1, strongLinks / 8) + 0.2 * food.datasetConfidence + 0.1 * Number(food.featured);
    scored.push({ food, score });
  }
  scored.sort((a, b) => b.score - a.score || a.food.name.localeCompare(b.food.name));
  const byGroup = new Map<FoodGroup, Food[]>();
  for (const { food } of scored) byGroup.set(food.group, [...(byGroup.get(food.group) ?? []), food]);
  const order = [...GENERAL_GROUP_ORDER, ...[...byGroup.keys()].filter((g) => !GENERAL_GROUP_ORDER.includes(g))];
  const foods: Food[] = [];
  for (let round = 0; foods.length < scored.length; round++) {
    let added = false;
    for (const group of order) {
      const next = byGroup.get(group)?.[round];
      if (next) {
        foods.push(next);
        added = true;
      }
    }
    if (!added) break;
  }
  return { foods, filteredOut };
}

const HELP_ORDER: Record<string, number> = { emergency: 0, urgent: 1, 'see-doctor': 2 };

function helpRules(concerns: Concern[]): { level: string; text: string }[] {
  const seen = new Map<string, string>();
  for (const c of concerns) for (const r of c.escalationRules) if (!seen.has(r.text)) seen.set(r.text, r.level);
  return [...seen].map(([text, level]) => ({ level, text })).sort((a, b) => (HELP_ORDER[a.level] ?? 3) - (HELP_ORDER[b.level] ?? 3));
}

function intentFor(concernIds: string[], nutrientIds: string[]): ResolvedIntent {
  return {
    mode: concernIds.length ? 'concern' : 'nutrient',
    requireNutrientMatch: nutrientIds.length > 0,
    concernIds,
    nutrientIds,
    foodIds: [],
    signalIds: [],
    limitIds: [],
    confidence: 1,
  };
}

/** Suggestions rotate; the weekly journal also lets people log other dates. */
function buildDays(items: PlanItem[], period: PlanPeriod, anchor: string): PlanDay[] {
  const calendar = periodDays(period, anchor);
  const n = items.length;
  const perDay = Math.min(FOODS_PER_DAY, n);
  return calendar.map((day, d) => ({
    ...day,
    index: d,
    foodIds: unique(Array.from({ length: perDay }, (_, k) => items[(d * perDay + k) % n]!.food.id)),
  }));
}

/**
 * Turns planner choices into a printable checklist. Foods come only from the
 * curated ranking (or, with no goal, a balanced pick across food groups) and
 * always respect the diet and allergen choices.
 */
export function buildPlan(index: DataIndex, choice: PlannerChoice, anchor?: string): FoodPlan {
  const periodAnchor = normalizeAnchor(choice.period, anchor);
  const concerns = realConcernIds(choice.concernIds)
    .map((id) => index.concerns.get(id))
    .filter((c): c is Concern => Boolean(c));
  const nutrients = realNutrientIds(choice.nutrientIds)
    .map((id) => index.nutrients.get(id))
    .filter((n): n is Nutrient => Boolean(n));
  const filters: FoodFilters = { diet: choice.diet, groups: [], excludeAllergens: choice.excludeAllergens };
  const size = choice.period === 'week' ? WEEK_ITEMS : MONTH_POOL;
  const mode: PlanMode = concerns.length ? 'concern' : nutrients.length ? 'nutrient' : 'general';

  let candidates: (PlanItem & { demote: boolean })[];
  let filteredOut: number;
  if (mode === 'general') {
    const general = generalCandidates(index, filters);
    filteredOut = general.filteredOut;
    candidates = general.foods.map((food) => ({
      food,
      reason: food.nutrients.length
        ? `Catalog links: ${food.nutrients.slice(0, 2).map(id => index.nutrients.get(id)?.shortName ?? id).join(', ')}.`
        : 'Included for food-group variety.',
      nutrientIds: food.nutrients.slice(0, 3),
      evidence: 'nutrient-basis',
      checkFirst: [],
      cautions: food.cautionConditions,
      demote: false,
    }));
  } else {
    const result = rankFoods(
      index,
      intentFor(
        concerns.map((c) => c.id),
        nutrients.map((n) => n.id),
      ),
      filters,
    );
    filteredOut = result.filteredOut;
    candidates = result.foods.filter(r => r.food.id !== 'ors').map((r: RankedFood) => {
      const split = splitCautions(r.food, r.caution, concerns);
      return {
        food: r.food,
        reason: r.reasons[0]?.text ?? r.food.tagline,
        nutrientIds: r.nutrients.slice(0, 3),
        evidence: r.evidence,
        ...split,
        demote: split.checkFirst.length > 0,
      };
    });
    // Safety first: foods with a caution about a chosen goal sink below the rest.
    candidates = [...candidates.filter((c) => !c.demote), ...candidates.filter((c) => c.demote)];
  }

  const picked = mode === 'general' ? candidates.slice(0, size) : pickDiverse(candidates, size, Math.ceil(size / 3));
  const items: PlanItem[] = picked.map((c) => ({
    food: c.food,
    reason: c.reason,
    nutrientIds: c.nutrientIds,
    evidence: c.evidence,
    checkFirst: c.checkFirst,
    cautions: c.cautions,
  }));

  const concernNames = concerns.map((c) => c.name);
  const nutrientNames = nutrients.map((n) => n.name);
  const focusLabel =
    mode === 'general'
      ? 'No specific issue \u00b7 balanced everyday foods'
      : [concernNames.join(', '), nutrientNames.length ? `Nutrient focus: ${nutrientNames.join(', ')}` : ''].filter(Boolean).join(' \u00b7 ');
  const title =
    mode === 'general'
      ? 'Balanced everyday food checklist'
      : mode === 'concern'
        ? `Food checklist for ${concernNames.join(', ')}`
        : `Food checklist: ${nutrientNames.join(', ')}`;

  const limitIds = unique(concerns.flatMap((c) => c.avoidOrLimit.map((l) => l.limitId)));
  const sourceIds = unique(
    mode === 'general'
      ? items.flatMap((i) => i.food.sourceRefs.map((r) => r.sourceId))
      : [...concerns.flatMap((c) => c.sourceRefs.map((r) => r.sourceId)), ...nutrients.flatMap((n) => n.sourceRefs.map((r) => r.sourceId))],
  ).filter((id) => index.sources.has(id));

  return {
    key: planKey(choice),
    mode,
    period: choice.period,
    anchor: periodAnchor,
    periodLabel: periodLabel(choice.period, periodAnchor),
    title,
    focusLabel,
    concerns,
    nutrients,
    items,
    days: items.length ? buildDays(items, choice.period, periodAnchor) : [],
    filteredOut,
    notices: unique(concerns.map((c) => c.notice).filter((n): n is string => Boolean(n))),
    whenToGetHelp: helpRules(concerns),
    limits: limitIds.map((id) => index.limits.get(id)).filter((l): l is Limit => Boolean(l)),
    sourceIds: sourceIds.slice(0, 6),
  };
}

/** Checkbox identity: the real date plus the food, so ticks belong to that day only. */
export const tickId = (date: string, foodId: string) => `${date}:${foodId}`;

/** Ticks that still belong to the current plan (foods can change when choices or data change). */
export function countTicks(plan: FoodPlan, ticks: ReadonlySet<string>): { done: number; total: number } {
  let done = 0;
  let total = 0;
  for (const day of plan.days) {
    for (const foodId of day.foodIds) {
      total++;
      if (ticks.has(tickId(day.date, foodId))) done++;
    }
  }
  return { done, total };
}