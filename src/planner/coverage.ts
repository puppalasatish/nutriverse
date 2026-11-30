import { tickId, type FoodPlan, type PlanDay } from './plan.ts';
import { GROUP_LABELS } from '../ranking/filters.ts';
import type { Food } from '../data/schema.ts';

export type DateOverrides = Record<string, string[]>;

export function withPlannedDates(plan: FoodPlan, overrides: DateOverrides): FoodPlan {
  if (!Object.keys(overrides).length) return plan;
  return { ...plan, days: plan.days.map(day => ({
    ...day, foodIds: plan.items.filter(({ food }) =>
      (overrides[food.id] ? overrides[food.id]!.includes(day.date) : day.foodIds.includes(food.id)),
    ).map(({ food }) => food.id),
  })) };
}

/** Leave logged dates intact; spread extra occasions out and trim the most crowded dates first. */
export function resizeDates(days: PlanDay[], foodId: string, count: number, ticks: ReadonlySet<string>): string[] {
  const chosen = new Set(days.filter(d => d.foodIds.includes(foodId)).map(d => d.index));
  const locked = days.filter(d => chosen.has(d.index) && ticks.has(tickId(d.date, foodId)));
  if (!Number.isInteger(count) || count < locked.length || count < 0 || count > days.length) throw new RangeError('Invalid occurrence target');
  const distance = (i: number) => Math.min(days.length, ...[...chosen].filter(j => j !== i).map(j => Math.abs(i - j)));
  while (chosen.size !== count) {
    const add = chosen.size < count;
    const eligible = days.filter(d => add ? !chosen.has(d.index) : chosen.has(d.index) && !ticks.has(tickId(d.date, foodId)));
    eligible.sort((a, b) => {
      const bySpacingOrLoad = distance(b.index) - distance(a.index) || a.foodIds.length - b.foodIds.length;
      return (add ? bySpacingOrLoad : -bySpacingOrLoad) || a.index - b.index;
    });
    if (add) chosen.add(eligible[0]!.index); else chosen.delete(eligible[0]!.index);
  }
  return days.filter(d => chosen.has(d.index)).map(d => d.date);
}

export function coverageRows(plan: FoodPlan) {
  return plan.items.map(item => ({
    item, days: plan.days.filter(d => d.foodIds.includes(item.food.id)),
  }));
}
export type CoverageRows = ReturnType<typeof coverageRows>;

export function varietySnapshot(plan: FoodPlan, rows: CoverageRows, ticks: ReadonlySet<string>) {
  const active = rows.filter(r => r.days.length);
  const tried = active.filter(r => (plan.period === 'week' ? plan.days : r.days).some(d => ticks.has(tickId(d.date, r.item.food.id))));
  const linked = (items: CoverageRows) => new Set(items.flatMap(r => r.item.food.nutrients));
  return {
    foods: active.length, tried: tried.length, groups: new Set(tried.map(r => r.item.food.group)).size,
    plannedLinks: linked(active), loggedLinks: linked(tried),
  };
}

export function aisle(food: Food): string {
  if (food.categories.includes('eggs')) return 'Eggs';
  return GROUP_LABELS[food.group];
}

/** A count in the catalog's own form, not a conversion from cooked food to raw groceries. */
export function shoppingAmount(food: Food, occasions: number): string {
  const serving = food.serving.replace(/^per\s+/i, '');
  if (/^100\s*(?:g|ml)\b/i.test(serving)) {
    return `${occasions} planned • choose your portion (catalog reference: ${serving})`;
  }
  const unit = serving.match(/\((?:~|about\s+)?(\d+(?:\.\d+)?)\s*(g|ml)(?:,\s*[^)]*)?\)$/i)
    ?? serving.match(/^(\d+(?:\.\d+)?)\s*(g|ml)\b/i);
  const total = unit ? Number((Number(unit[1]) * occasions).toFixed(1)) : null;
  return `${occasions} × ${serving}${total !== null && occasions > 1 ? ` ≈ ${total.toLocaleString('en-GB')} ${unit![2]!.toLowerCase()} as served` : ''}`;
}
