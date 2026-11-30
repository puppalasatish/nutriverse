import { describe, it, expect } from 'vitest';
import { PLANNING_GOALS } from '../../data-src/curation/planningGoals.ts';
import { foodCautions, FOOD_CAUTION_RULES } from '../safety/foodCautions.ts';
import { data } from '../test/fixtures.ts';

describe('sourced planning goals', () => {
  it('requires food-specific composition evidence as well as a role reference for every new nutrient-based link', () => {
    const foods = new Map(data.foods.map(f => [f.id, f]));
    const rules = new Map(PLANNING_GOALS.map(g => [g.id, g]));
    const failures: string[] = [];
    for (const r of data.relationships) {
      const rule = rules.get(r.concernId);
      if (!rule) continue;
      const food = foods.get(r.foodId)!;
      const refs = new Set(r.sourceRefs.map(s => s.sourceId));
      if (!rule.accepts(food) || !rule.sources.every(s => refs.has(s)) ||
        (rule.nutrients.length && (!r.nutrients.length || r.nutrients.some(id =>
          !rule.nutrients.includes(id) || !food.nutrientEvidence.some(e => e.origin === 'composition' && e.amount !== null && e.nutrientId === id && refs.has(e.sourceId)))))) {
        failures.push(`${r.concernId}:${r.foodId}`);
      }
    }
    expect(failures).toEqual([]);
    expect(data.relationships.some(r => r.concernId === 'vegetarian-b12')).toBe(true);
    expect(data.relationships.some(r => r.concernId === 'vegetarian-b12' && ['spinach', 'egg', 'chicken'].includes(r.foodId))).toBe(false);
  });

  it('uses selective, cited cautions instead of treating all kidney or pregnancy foods as unsafe', () => {
    const find = (id: string) => data.foods.find(f => f.id === id)!;
    expect(foodCautions(find('banana'), ['kidney-care']).map(c => c.action)).toContain('note');
    expect(foodCautions(find('banana'), ['better-sleep'])).toEqual([]);
    expect(foodCautions(find('surmai'), ['pregnancy']).map(c => c.action)).toContain('omit');
    expect(foodCautions(find('lamb-liver'), ['pregnancy', 'tissue-renewal']).map(c => c.action)).toContain('omit');
    expect(foodCautions(find('starfruit'), ['kidney-care', 'fruit-breakfast']).map(c => c.action)).toContain('omit');
    expect(foodCautions(find('sardine'), ['pregnancy']).map(c => c.action)).toEqual(['note']);
    for (const rule of FOOD_CAUTION_RULES) expect(data.sources.find(s => s.id === rule.sourceId)?.url).toMatch(/^https:/);
  });
});
