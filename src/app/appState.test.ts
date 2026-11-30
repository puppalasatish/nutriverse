import { describe, expect, it } from 'vitest';
import type { Analysis } from '../ai/intentPipeline.ts';
import { appReducer, initialState, type AppState } from './appState.ts';

const analysis = (blocksFoods = false) => ({ safety: { blocksFoods } }) as unknown as Analysis;
const idle: AppState = appReducer(initialState, { type: 'booted' });

describe('app state machine', () => {
  it('ignores submits while booting and empty queries', () => {
    expect(appReducer(initialState, { type: 'submit', query: 'sleep' })).toBe(initialState);
    expect(appReducer(idle, { type: 'submit', query: '   ' })).toBe(idle);
  });

  it('goes idle → analyzing → results', () => {
    const s1 = appReducer(idle, { type: 'submit', query: '  better sleep ' });
    expect(s1).toMatchObject({ phase: 'analyzing', query: 'better sleep', requestId: 1 });
    const s2 = appReducer(s1, { type: 'analyzed', requestId: 1, analysis: analysis() });
    expect(s2.phase).toBe('results');
  });

  it('routes red-flag answers to the safety screen', () => {
    const s1 = appReducer(idle, { type: 'submit', query: 'chest pain' });
    expect(appReducer(s1, { type: 'analyzed', requestId: 1, analysis: analysis(true) }).phase).toBe('safety');
  });

  it('drops late answers from an older search', () => {
    const s1 = appReducer(idle, { type: 'submit', query: 'sleep' });
    const s2 = appReducer(s1, { type: 'submit', query: 'iron' });
    expect(appReducer(s2, { type: 'analyzed', requestId: 1, analysis: analysis() })).toBe(s2);
    expect(appReducer(appReducer(s2, { type: 'reset' }), { type: 'analyzed', requestId: 2, analysis: analysis() }).phase).toBe('idle');
  });

  it('keeps filters across searches and clears the selection', () => {
    let s = appReducer(idle, { type: 'set-filters', filters: { diet: 'veg', groups: [], excludeAllergens: [] } });
    s = appReducer(s, { type: 'select-food', id: 'spinach' });
    s = appReducer(s, { type: 'submit', query: 'iron' });
    expect(s.filters.diet).toBe('veg');
    expect(s.selectedFoodId).toBeNull();
  });
});
