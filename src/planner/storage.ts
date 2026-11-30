import { ALLERGENS, type Allergen } from '../data/schema.ts';
import type { DietFilter } from '../ranking/filters.ts';
import { DEFAULT_CHOICE, MAX_PLAN_CHOICES, type PlanPeriod, type PlannerChoice } from './plan.ts';
import type { DateOverrides } from './coverage.ts';

export const PLANNER_STORAGE_KEY = 'nutriverse.planner.v2';
/** Older checklists (one per plan and calendar period) are dropped first once this many have saved ticks. */
const MAX_SAVED_PLANS = 36;

interface Saved {
  choice: PlannerChoice;
  ticks: Record<string, string[]>;
  dates?: Record<string, DateOverrides>;
  theme?: 'light' | 'dark';
}

const DIETS: DietFilter[] = ['all', 'veg', 'egg', 'non-veg'];
const PERIODS: PlanPeriod[] = ['week', 'month'];
const isId = (v: unknown): v is string => typeof v === 'string' && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(v);
const ids = (v: unknown) => (Array.isArray(v) ? v.filter(isId).slice(0, MAX_PLAN_CHOICES) : []);
const isTick = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}:[a-z0-9-]+$/.test(v);

function read(): Saved {
  try {
    const raw = JSON.parse(localStorage.getItem(PLANNER_STORAGE_KEY) ?? 'null') as Partial<Saved> | null;
    if (!raw || typeof raw !== 'object') return { choice: DEFAULT_CHOICE, ticks: {} };
    const c = (raw.choice ?? {}) as Partial<PlannerChoice>;
    const choice: PlannerChoice = {
      concernIds: ids(c.concernIds),
      nutrientIds: ids(c.nutrientIds),
      diet: DIETS.includes(c.diet as DietFilter) ? (c.diet as DietFilter) : 'all',
      excludeAllergens: Array.isArray(c.excludeAllergens) ? c.excludeAllergens.filter((a): a is Allergen => ALLERGENS.includes(a as Allergen)) : [],
      period: PERIODS.includes(c.period as PlanPeriod) ? (c.period as PlanPeriod) : 'week',
    };
    const ticks: Record<string, string[]> = {};
    if (raw.ticks && typeof raw.ticks === 'object') {
      for (const [k, v] of Object.entries(raw.ticks)) if (Array.isArray(v)) ticks[k] = v.filter(isTick);
    }
    const dates: Record<string, DateOverrides> = {};
    for (const [k, foods] of Object.entries(raw.dates ?? {})) {
      if (!foods || typeof foods !== 'object') continue;
      dates[k] = Object.fromEntries(Object.entries(foods).filter(([id, days]) =>
        isId(id) && Array.isArray(days) && days.length <= 31 && days.every(d => typeof d === 'string' && /^\d{4}-\d\d-\d\d$/.test(d))));
    }
    return { choice, ticks, dates, theme: raw.theme === 'dark' ? 'dark' : 'light' };
  } catch {
    return { choice: DEFAULT_CHOICE, ticks: {} };
  }
}

/** False when the browser refuses the write (private mode, storage full or disabled). */
function write(saved: Saved): boolean {
  try {
    localStorage.setItem(PLANNER_STORAGE_KEY, JSON.stringify(saved));
    return true;
  } catch {
    return false;
  }
}

export const loadChoice = (): PlannerChoice => read().choice;

/** Returns false if the choice could not be saved; it still applies for this visit. */
export function saveChoice(choice: PlannerChoice): boolean {
  return write({ ...read(), choice });
}

/** Ticks belong to one plan in one calendar week or month, so a new period starts empty. */
const ticksKey = (planKey: string, period: PlanPeriod, anchor: string) => `${planKey}|${period}|${anchor}`;

export const loadTheme = () => read().theme ?? 'light';
export const saveTheme = (theme: 'light' | 'dark') => write({ ...read(), theme });
export const loadDates = (key: string, anchor: string): DateOverrides => read().dates?.[ticksKey(key, 'month', anchor)] ?? {};
export function saveDates(key: string, anchor: string, dates: DateOverrides) {
  const saved = read();
  const next = { ...saved.dates };
  const id = ticksKey(key, 'month', anchor);
  delete next[id];
  next[id] = dates;
  for (const old of Object.keys(next).slice(0, -MAX_SAVED_PLANS)) delete next[old];
  return write({ ...saved, dates: next });
}

export function loadTicks(planKey: string, period: PlanPeriod, anchor: string): Set<string> {
  return new Set(read().ticks[ticksKey(planKey, period, anchor)] ?? []);
}

/** Returns false if the ticks could not be saved; they still apply for this visit. */
export function saveTicks(planKey: string, period: PlanPeriod, anchor: string, ticks: ReadonlySet<string>): boolean {
  const saved = read();
  const key = ticksKey(planKey, period, anchor);
  const next = { ...saved.ticks };
  delete next[key];
  if (ticks.size) next[key] = [...ticks];
  const keys = Object.keys(next);
  for (const old of keys.slice(0, Math.max(0, keys.length - MAX_SAVED_PLANS))) delete next[old];
  return write({ ...saved, ticks: next });
}

/** Forgets saved planner preferences and every saved tick on this device; false if the browser refused. */
export function clearPlannerData(): boolean {
  try {
    localStorage.removeItem(PLANNER_STORAGE_KEY);
    return localStorage.getItem(PLANNER_STORAGE_KEY) === null;
  } catch {
    return false;
  }
}
