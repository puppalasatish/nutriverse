/**
 * Calendar maths for planner periods. Dates are plain `YYYY-MM-DD` strings and all
 * arithmetic runs in UTC, so daylight-saving changes never shift a day.
 */
export type PlanPeriod = 'week' | 'month';

export const WEEK_DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'] as const;
export const WEEK_DAY_NAMES = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'] as const;
export const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;
const MONTH_SHORT = MONTH_NAMES.map((m) => m.slice(0, 3));

export interface CalendarDay {
  /** `YYYY-MM-DD` */
  date: string;
  /** 0 = Monday ... 6 = Sunday */
  weekday: number;
  dayOfMonth: number;
  /** "Mon 3" */
  label: string;
  /** "Monday 3 February 2025" */
  long: string;
  /** Row of a Monday-first calendar grid, from 1. */
  week: number;
}

const pad = (n: number) => String(n).padStart(2, '0');
const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MONTH_RE = /^(\d{4})-(\d{2})$/;
const DAY_MS = 86_400_000;

export const isoDate = (year: number, month: number, day: number) => `${year}-${pad(month)}-${pad(day)}`;

export function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

function toUtc(date: string): Date | null {
  const m = DATE_RE.exec(date);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > daysInMonth(y, mo)) return null;
  return new Date(Date.UTC(y, mo - 1, d));
}

const fromUtc = (d: Date) => isoDate(d.getUTCFullYear(), d.getUTCMonth() + 1, d.getUTCDate());

export const isValidDate = (date: string) => toUtc(date) !== null;

export function isValidMonth(month: string): boolean {
  const m = MONTH_RE.exec(month);
  return Boolean(m && Number(m[2]) >= 1 && Number(m[2]) <= 12);
}

/** The local calendar date (not UTC) of `now`. */
export const todayIso = (now: Date = new Date()) => isoDate(now.getFullYear(), now.getMonth() + 1, now.getDate());

export function addDays(date: string, days: number): string {
  const d = toUtc(date);
  if (!d) throw new Error(`Invalid date ${date}`);
  return fromUtc(new Date(d.getTime() + days * DAY_MS));
}

const weekdayOf = (d: Date) => (d.getUTCDay() + 6) % 7;

/** Monday of the week containing `date`. */
export function weekStartOf(date: string): string {
  const d = toUtc(date);
  if (!d) throw new Error(`Invalid date ${date}`);
  return addDays(date, -weekdayOf(d));
}

export const monthOf = (date: string) => date.slice(0, 7);

export function addMonths(month: string, n: number): string {
  const [y, m] = month.split('-').map(Number) as [number, number];
  const total = y * 12 + (m - 1) + n;
  return `${Math.floor(total / 12)}-${pad((total % 12) + 1)}`;
}

/** Week anchors are the Monday date; month anchors are `YYYY-MM`. */
export function currentAnchor(period: PlanPeriod, now: Date = new Date()): string {
  const today = todayIso(now);
  return period === 'week' ? weekStartOf(today) : monthOf(today);
}

/** Coerces any saved or typed anchor into a valid one for the period, falling back to today. */
export function normalizeAnchor(period: PlanPeriod, anchor: string | null | undefined, now: Date = new Date()): string {
  if (period === 'week') {
    if (anchor && isValidDate(anchor)) return weekStartOf(anchor);
    if (anchor && isValidMonth(anchor)) return weekStartOf(`${anchor}-01`);
  } else {
    if (anchor && isValidMonth(anchor)) return anchor;
    if (anchor && isValidDate(anchor)) return monthOf(anchor);
  }
  return currentAnchor(period, now);
}

function describe(date: string, firstWeekday: number, firstDay: string): CalendarDay {
  const d = toUtc(date)!;
  const weekday = weekdayOf(d);
  const offset = Math.round((d.getTime() - toUtc(firstDay)!.getTime()) / DAY_MS);
  return {
    date,
    weekday,
    dayOfMonth: d.getUTCDate(),
    label: `${WEEK_DAYS[weekday]} ${d.getUTCDate()}`,
    long: `${WEEK_DAY_NAMES[weekday]} ${d.getUTCDate()} ${MONTH_NAMES[d.getUTCMonth()]} ${d.getUTCFullYear()}`,
    week: Math.floor((offset + firstWeekday) / 7) + 1,
  };
}

/** Every real date in the period: 7 for a week, 28-31 for a month. */
export function periodDays(period: PlanPeriod, anchor: string): CalendarDay[] {
  const a = normalizeAnchor(period, anchor);
  const first = period === 'week' ? a : `${a}-01`;
  const [y, m] = first.split('-').map(Number) as [number, number];
  const count = period === 'week' ? 7 : daysInMonth(y, m);
  const firstWeekday = weekdayOf(toUtc(first)!);
  return Array.from({ length: count }, (_, i) => describe(addDays(first, i), firstWeekday, first));
}

const short = (date: string) => {
  const d = toUtc(date)!;
  return { day: d.getUTCDate(), month: MONTH_SHORT[d.getUTCMonth()]!, year: d.getUTCFullYear() };
};

/** "February 2024", "3 - 9 Feb 2025", "26 Feb - 3 Mar 2024" or "29 Dec 2025 - 4 Jan 2026". */
export function periodLabel(period: PlanPeriod, anchor: string): string {
  const a = normalizeAnchor(period, anchor);
  if (period === 'month') {
    const [y, m] = a.split('-').map(Number) as [number, number];
    return `${MONTH_NAMES[m - 1]} ${y}`;
  }
  const s = short(a);
  const e = short(addDays(a, 6));
  if (s.year !== e.year) return `${s.day} ${s.month} ${s.year} \u2013 ${e.day} ${e.month} ${e.year}`;
  if (s.month !== e.month) return `${s.day} ${s.month} \u2013 ${e.day} ${e.month} ${e.year}`;
  return `${s.day} \u2013 ${e.day} ${e.month} ${e.year}`;
}

export const shiftAnchor = (period: PlanPeriod, anchor: string, steps: number) =>
  period === 'week' ? addDays(normalizeAnchor('week', anchor), steps * 7) : addMonths(normalizeAnchor('month', anchor), steps);

/** Choices for the period picker: a little history, a year ahead, and always the selected period. */
export function anchorOptions(period: PlanPeriod, selected: string, now: Date = new Date()): string[] {
  const current = currentAnchor(period, now);
  const [back, ahead] = period === 'week' ? [4, 26] : [3, 12];
  const list = Array.from({ length: back + ahead + 1 }, (_, i) => shiftAnchor(period, current, i - back));
  const sel = normalizeAnchor(period, selected, now);
  if (!list.includes(sel)) list.push(sel);
  return list.sort();
}