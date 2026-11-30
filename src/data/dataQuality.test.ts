import { describe, expect, it } from 'vitest';
import { data } from '../test/fixtures.ts';
import { assessDataQuality } from './dataQuality.ts';

describe('data quality report', () => {
  it('derives counts, priorities and progress from the validated dataset', () => {
    const report = assessDataQuality(data);

    expect(report.counts).toMatchObject({
      foods: data.foods.length,
      concerns: data.concerns.length,
      nutrients: data.nutrients.length,
      foodGoalLinks: data.relationships.length,
      foodNutrientLinks: data.foods.reduce((sum, food) => sum + food.nutrients.length, 0),
    });
    expect(report.targets.map(({ priority }) => priority)).toEqual(['Medium', 'Medium', 'Medium', 'Highest']);
    expect(report.targets.every(({ progress }) => progress >= 0 && progress <= 100)).toBe(true);
    expect(report.qualityAreas.map(({ id, priority }) => [id, priority])).toEqual([
      ['food-nutrients', 'Highest'],
      ['aliases', 'High'],
      ['cautions', 'High'],
      ['relationship-evidence', 'High'],
    ]);
    expect(report.evidence.sourceCitedLinks).toBe(data.relationships.length);
    expect(report.evidence.deckOnlyLinks + report.evidence.nonDeckCitedLinks).toBe(data.relationships.length);
  });

  it('reports named nutrient gaps and untracked provenance dimensions', () => {
    const report = assessDataQuality(data);

    expect(report.nutrientGaps.map(({ id }) => id)).toEqual(['vitamin-d', 'vitamin-b12', 'omega-3', 'iodine']);
    expect(report.nutrientGaps.find(({ id }) => id === 'vitamin-b12')?.vegetarianFoods).toBeGreaterThan(0);
    expect(report.nutrientGaps.find(({ id }) => id === 'omega-3')?.foodGroups.length).toBeGreaterThan(1);
    expect(report.regionalTagsTracked).toBe(false);
    expect(report.measuredNutrientPairs).toBeGreaterThan(0);
    expect(report.measuredNutrientPairs).toBeLessThanOrEqual(report.counts.foodNutrientLinks);
  });

  it('meets the upper-end catalog targets using distinct IDs and only qualifying evidence', () => {
    const report = assessDataQuality(data);
    expect(new Set(data.foods.map(f => f.id)).size).toBeGreaterThanOrEqual(350);
    expect(new Set(data.concerns.map(c => c.id)).size).toBeGreaterThanOrEqual(150);
    expect(new Set(data.nutrients.map(n => n.id)).size).toBeGreaterThanOrEqual(45);
    expect(report.evidence.independentlySupportedLinks).toBeGreaterThanOrEqual(3500);
    expect(report.targets.map(t => t.minimum)).toEqual([350, 150, 45, 3500]);
    expect(report.targets.every(t => t.current >= t.minimum && t.progress === 100)).toBe(true);
  });
});
