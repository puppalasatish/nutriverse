import { describe, expect, it } from 'vitest';
import { anchorOptions, normalizeAnchor, periodDays, periodLabel, shiftAnchor } from './calendar.ts';

describe('planner calendar', () => {
  it.each([
    ['2024-02', 29, '2024-02-29', 'Thu 1'],
    ['2023-02', 28, '2023-02-28', 'Wed 1'],
    ['2025-04', 30, '2025-04-30', 'Tue 1'],
    ['2025-07', 31, '2025-07-31', 'Tue 1'],
  ])('lists every real date of %s', (month, count, last, firstLabel) => {
    const days = periodDays('month', month);
    expect(days).toHaveLength(count);
    expect(days[0]).toMatchObject({ date: `${month}-01`, label: firstLabel, week: 1 });
    expect(days.at(-1)!.date).toBe(last);
    expect(new Set(days.map((d) => d.date)).size).toBe(count);
  });

  it('places month days on a Monday-first grid', () => {
    const days = periodDays('month', '2024-02');
    // 1 Feb 2024 is a Thursday, so Monday 5 Feb starts the second row.
    expect(days[0]!.weekday).toBe(3);
    expect(days.find((d) => d.date === '2024-02-05')).toMatchObject({ weekday: 0, week: 2 });
    expect(days.find((d) => d.date === '2024-02-29')).toMatchObject({ weekday: 3, week: 5, long: 'Thursday 29 February 2024' });
  });

  it('anchors a week to its Monday across month, leap-day and year ends', () => {
    expect(normalizeAnchor('week', '2024-02-28')).toBe('2024-02-26');
    expect(periodDays('week', '2024-02-28').map((d) => d.label)).toEqual(['Mon 26', 'Tue 27', 'Wed 28', 'Thu 29', 'Fri 1', 'Sat 2', 'Sun 3']);
    expect(periodLabel('week', '2024-02-26')).toBe('26 Feb \u2013 3 Mar 2024');
    expect(periodLabel('week', '2025-12-31')).toBe('29 Dec 2025 \u2013 4 Jan 2026');
    expect(periodLabel('month', '2024-02')).toBe('February 2024');
  });

  it('steps between periods and always offers the selected one', () => {
    expect(shiftAnchor('month', '2024-12', 1)).toBe('2025-01');
    expect(shiftAnchor('month', '2024-01', -1)).toBe('2023-12');
    expect(shiftAnchor('week', '2024-02-26', 1)).toBe('2024-03-04');
    const now = new Date(2025, 5, 18);
    const months = anchorOptions('month', '2020-01', now);
    expect(months).toContain('2025-06');
    expect(months[0]).toBe('2020-01');
    expect(anchorOptions('week', '2025-06-18', now)).toContain('2025-06-16');
  });

  it('falls back to the current period for invalid anchors', () => {
    const now = new Date(2025, 5, 18);
    expect(normalizeAnchor('month', '2025-13', now)).toBe('2025-06');
    expect(normalizeAnchor('week', '2025-02-30', now)).toBe('2025-06-16');
  });
});