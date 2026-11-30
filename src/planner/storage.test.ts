import { afterEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_CHOICE, type PlannerChoice } from './plan.ts';
import { clearPlannerData, loadChoice, loadTicks, PLANNER_STORAGE_KEY, saveChoice, saveTicks } from './storage.ts';

const choice = (patch: Partial<PlannerChoice>): PlannerChoice => ({ ...DEFAULT_CHOICE, ...patch });
const blocked = () => {
  throw new DOMException('Storage is full', 'QuotaExceededError');
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('planner storage', () => {
  it('keeps choices and keys ticks by plan and calendar period', () => {
    const c = choice({ concernIds: ['better-sleep'], diet: 'veg', excludeAllergens: ['milk'], period: 'month' });
    expect(saveChoice(c)).toBe(true);
    expect(loadChoice()).toEqual(c);

    expect(saveTicks('plan-a', 'month', '2024-02', new Set(['2024-02-29:banana']))).toBe(true);
    expect([...loadTicks('plan-a', 'month', '2024-02')]).toEqual(['2024-02-29:banana']);
    expect(loadTicks('plan-a', 'month', '2024-03').size).toBe(0);
    expect(loadTicks('plan-a', 'week', '2024-02-26').size).toBe(0);
    expect(loadTicks('plan-b', 'month', '2024-02').size).toBe(0);
  });

  it('clears saved choices and ticks on request', () => {
    saveChoice(choice({ diet: 'veg' }));
    saveTicks('plan-a', 'week', '2024-02-26', new Set(['2024-02-26:banana']));
    expect(clearPlannerData()).toBe(true);
    expect(loadChoice()).toEqual(DEFAULT_CHOICE);
    expect(loadTicks('plan-a', 'week', '2024-02-26').size).toBe(0);
  });

  it('reports failed writes instead of hiding them', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(blocked);
    expect(saveChoice(choice({ diet: 'veg' }))).toBe(false);
    expect(saveTicks('plan-a', 'week', '2024-02-26', new Set(['2024-02-26:banana']))).toBe(false);
    expect(localStorage.getItem(PLANNER_STORAGE_KEY)).toBeNull();
  });

  it('never reports a clear that the browser refused', () => {
    saveChoice(choice({ diet: 'veg' }));
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(blocked);
    expect(clearPlannerData()).toBe(false);
    expect(loadChoice().diet).toBe('veg');

    vi.restoreAllMocks();
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {});
    expect(clearPlannerData()).toBe(false);
  });

  it('ignores corrupted saved data', () => {
    localStorage.setItem(PLANNER_STORAGE_KEY, '{"choice":{"diet":"meat","concernIds":["<x>"]},"ticks":{"k":["bad",1]}}');
    expect(loadChoice()).toEqual(DEFAULT_CHOICE);
    expect(loadTicks('k', 'week', '2024-02-26').size).toBe(0);
  });
});
