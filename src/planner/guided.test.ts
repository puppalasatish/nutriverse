import { describe, expect, it } from 'vitest';
import { concernDetail, GENERAL_GOAL, GENERAL_NUTRIENT, optionMatches } from './guided.ts';

describe('guided pickers', () => {
  it('finds the general options for "no issues" and "general"', () => {
    expect(optionMatches(GENERAL_GOAL, 'no issues')).toBe(true);
    expect(optionMatches(GENERAL_GOAL, 'General')).toBe(true);
    expect(optionMatches(GENERAL_NUTRIENT, 'general')).toBe(true);
    expect(optionMatches(GENERAL_GOAL, 'poor sleep')).toBe(false);
  });

  it('labels how the catalogue backs each goal', () => {
    expect(concernDetail({ kind: 'condition', planningBasis: 'condition-guidance' })).toBe('Health guidance \u00b7 Condition');
    expect(concernDetail({ kind: 'goal', planningBasis: 'ingredient' })).toBe('Food planning \u00b7 Goal');
    expect(concernDetail({ kind: 'wellness', planningBasis: 'nutrient-role' })).toBe('Nutrient role \u00b7 Wellness');
    expect(concernDetail({ kind: 'goal' })).toBe('Goal');
  });
});
