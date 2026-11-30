import { describe, expect, it } from 'vitest';
import { search } from '../test/fixtures.ts';
import { DEFAULT_FILTERS } from './filters.ts';

describe('food ranking', () => {
  it('ranks by score with tiers, reasons and sources', () => {
    const { result } = search('foods rich in iron');
    expect(result.foods.length).toBeGreaterThan(5);
    const scores = result.foods.map((f) => f.score);
    expect(scores).toEqual([...scores].sort((a, b) => b - a));
    expect(result.foods[0]!.display).toBe(1);
    expect(result.foods[0]!.tier).toBe('primary');
    for (const f of result.foods) {
      expect(f.reasons.length, f.food.id).toBeGreaterThan(0);
      expect(f.score).toBeGreaterThan(0);
      expect(f.score).toBeLessThanOrEqual(1);
    }
  });

  it('applies the veg filter and reports what was hidden', () => {
    const all = search('foods rich in omega 3').result;
    const veg = search('foods rich in omega 3', { ...DEFAULT_FILTERS, diet: 'veg' }).result;
    expect(all.foods.some((f) => f.food.diet === 'non-veg')).toBe(true);
    expect(veg.foods.every((f) => f.food.diet === 'veg')).toBe(true);
    expect(veg.filteredOut).toBeGreaterThan(0);
  });

  it('hides foods with excluded allergens', () => {
    const { result } = search('foods rich in protein', { ...DEFAULT_FILTERS, excludeAllergens: ['milk'] });
    expect(result.foods.length).toBeGreaterThan(0);
    expect(result.foods.every((f) => !f.food.allergens.includes('milk'))).toBe(true);
  });

  it('is deterministic', () => {
    const a = search('better sleep').result.foods.map((f) => f.food.id);
    const b = search('better sleep').result.foods.map((f) => f.food.id);
    expect(a).toEqual(b);
  });
});
