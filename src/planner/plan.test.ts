import { describe, expect, it } from 'vitest';
import { DEFAULT_FILTERS } from '../ranking/filters.ts';
import { rankFoods } from '../ranking/rankFoods.ts';
import { index } from '../test/fixtures.ts';
import { coverageRows, resizeDates, shoppingAmount, varietySnapshot, withPlannedDates } from './coverage.ts';
import {
  buildPlan,
  countTicks,
  DEFAULT_CHOICE,
  GENERAL_GOAL_ID,
  GENERAL_NUTRIENT_ID,
  isGeneralRequest,
  isRoutineFood,
  tickId,
  type PlannerChoice,
} from './plan.ts';

const choice = (patch: Partial<PlannerChoice>): PlannerChoice => ({ ...DEFAULT_CHOICE, ...patch });
const food = (id: string) => index.foods.get(id)!;

describe('food plans', () => {
  it.each(['no issues', 'General', 'none', "I'm healthy", 'nothing specific', 'balanced diet'])('treats "%s" as a general request', (text) => {
    expect(isGeneralRequest(text)).toBe(true);
  });

  it.each(['poor sleep', 'foods rich in iron', 'no sleep', ''])('keeps "%s" as a normal search', (text) => {
    expect(isGeneralRequest(text)).toBe(false);
  });

  it('builds a balanced general checklist with no choice or the general options', () => {
    for (const c of [DEFAULT_CHOICE, choice({ concernIds: [GENERAL_GOAL_ID], nutrientIds: [GENERAL_NUTRIENT_ID] })]) {
      const plan = buildPlan(index, c, '2025-06-16');
      expect(plan.mode).toBe('general');
      expect(plan.items.length).toBeGreaterThanOrEqual(8);
      expect(new Set(plan.items.map((i) => i.food.group)).size).toBeGreaterThanOrEqual(5);
    }
  });

  it('leaves ORS, supplements, cooking fats and seasonings out of general checklists', () => {
    for (const id of ['ors', 'ghee', 'mustard-oil', 'turmeric', 'jaggery']) expect(isRoutineFood(food(id))).toBe(false);
    for (const id of ['spinach', 'banana', 'curd', 'nimbu-pani']) expect(isRoutineFood(food(id))).toBe(true);
    const month = buildPlan(index, choice({ period: 'month' }), '2025-07');
    expect(month.items.every((i) => isRoutineFood(i.food))).toBe(true);
  });

  it('respects the diet and allergen choices', () => {
    const plan = buildPlan(index, choice({ nutrientIds: ['protein'], diet: 'veg', excludeAllergens: ['milk', 'peanuts'] }));
    expect(plan.items.length).toBeGreaterThan(0);
    for (const item of plan.items) {
      expect(item.food.diet).toBe('veg');
      expect(item.food.allergens).not.toContain('milk');
      expect(item.food.allergens).not.toContain('peanuts');
    }
    expect(plan.filteredOut).toBeGreaterThan(0);
  });

  it('only includes foods linked to a requested nutrient when a goal is also selected', () => {
    const plan = buildPlan(index, choice({ concernIds: ['everyday-variety'], nutrientIds: ['iron', 'vitamin-c'] }));
    expect(plan.items.length).toBeGreaterThan(0);
    for (const { food, nutrientIds } of plan.items) {
      expect(food.nutrients.some(id => id === 'iron' || id === 'vitamin-c')).toBe(true);
      expect(['iron', 'vitamin-c']).toContain(nutrientIds[0]);
    }
    expect(buildPlan(index, choice({ concernIds: ['kidney-stone-fluid'], nutrientIds: ['vitamin-b12'] })).items).toHaveLength(0);
  });

  it('dates a monthly rotation on every day of the chosen month', () => {
    const plan = buildPlan(index, choice({ concernIds: ['better-sleep'], period: 'month' }), '2024-02');
    expect(plan.periodLabel).toBe('February 2024');
    expect(plan.days).toHaveLength(29);
    expect(plan.days.at(-1)!.date).toBe('2024-02-29');
    for (const day of plan.days) {
      expect(day.foodIds.length).toBeGreaterThan(0);
      expect(day.foodIds.length).toBeLessThanOrEqual(3);
      expect(new Set(day.foodIds).size).toBe(day.foodIds.length);
    }
    expect(new Set(plan.days.flatMap((d) => d.foodIds))).toEqual(new Set(plan.items.map((i) => i.food.id)));
  });

  it('shops for the weekly suggestions, not all journal cells; extra logs count toward variety', () => {
    const plan = buildPlan(index, choice({}), '2024-02-28');
    const first = plan.days[0]!;
    const included = first.foodIds[0]!;
    const extra = plan.items.find(i => !first.foodIds.includes(i.food.id))!.food.id;
    const ticks = new Set([tickId(first.date, included), tickId(first.date, extra), tickId('2024-03-04', included)]);
    const rows = coverageRows(plan);
    expect(countTicks(plan, ticks)).toEqual({ done: 1, total: 21 });
    expect(rows.reduce((n,r) => n + r.days.length, 0)).toBe(21);
    expect(varietySnapshot(plan, rows, ticks).tried).toBe(2);
  });

  it('resizes a monthly target without losing ticked dates or changing other foods', () => {
    const plan = buildPlan(index, choice({ period: 'month' }), '2024-02');
    const [row, other] = coverageRows(plan);
    const id = row!.item.food.id;
    const keep = row!.days.at(-1)!.date;
    const ticks = new Set([tickId(keep, id)]);
    for (const n of [1, 6, 10, 29]) {
      const dates = resizeDates(plan.days, id, n, ticks);
      expect(dates).toContain(keep);
      expect(new Set(dates).size).toBe(n);
      const rows = coverageRows(withPlannedDates(plan, { [id]: dates }));
      expect(rows[0]!.days.map(d => d.date)).toEqual(dates);
      expect(rows[1]!.days.map(d => d.date)).toEqual(other!.days.map(d => d.date));
    }
    expect(() => resizeDates(plan.days, id, 0, ticks)).toThrow(RangeError);
    expect(resizeDates(plan.days, id, 0, new Set())).toEqual([]);
    expect(shoppingAmount(food('curd'), 10)).toBe('10 × 1 katori (150 g) ≈ 1,500 g as served');
    expect(shoppingAmount(food('spinach'), 6)).toContain('6 × 1 cup cooked (180 g)');
    expect(shoppingAmount(food('salmon'), 5)).toContain('choose your portion');
  });

  it('explains an empty plan when filters hide every match', () => {
    const plan = buildPlan(index, choice({ nutrientIds: ['vitamin-b12'], diet: 'veg', excludeAllergens: ['milk'] }));
    expect(plan.items).toHaveLength(0);
    expect(plan.days).toHaveLength(0);
    expect(plan.filteredOut).toBeGreaterThan(0);
  });

  it.each([
    ['kidney-care', /kidney/, true],
    ['pregnancy', /pregnan|breastfeed/, false],
  ])('puts %s cautions first and ranks those foods lower', (concernId, term, expectFlag) => {
    const plan = buildPlan(index, choice({ concernIds: [concernId] }));
    const ranked = new Map(rankFoods(index, { mode: 'concern', concernIds: [concernId], nutrientIds: [], foodIds: [], signalIds: [], limitIds: [], confidence: 1 }, DEFAULT_FILTERS).foods.map((r) => [r.food.id, r.caution]));
    const flagged = plan.items.map((i) => i.checkFirst.length > 0);
    if (expectFlag) expect(flagged).toContain(true);
    if (flagged.includes(true)) expect(flagged.slice(flagged.indexOf(true)).every(Boolean)).toBe(true);
    for (const item of plan.items) {
      const rankedCaution = ranked.get(item.food.id);
      if (rankedCaution) expect(item.checkFirst[0]).toBe(rankedCaution);
      for (const c of item.food.cautionConditions.filter((x) => term.test(x.toLowerCase()))) expect(item.checkFirst).toContain(c);
      expect(item.cautions.some((c) => item.checkFirst.includes(c))).toBe(false);
    }
  });
});
