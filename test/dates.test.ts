import { describe, expect, it } from 'vitest';
import { addDays, todayInTz } from '../src/lib/dates';

describe('todayInTz', () => {
  it('returns YYYY-MM-DD', () => {
    expect(todayInTz('Europe/Prague')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });

  it('splits the calendar date across the date line', () => {
    // 2026-03-15 12:00 UTC: Kiritimati (UTC+14) is already on the 16th,
    // Midway (UTC-11) is still on the 15th.
    const instant = new Date('2026-03-15T12:00:00Z');
    expect(todayInTz('Pacific/Kiritimati', instant)).toBe('2026-03-16');
    expect(todayInTz('Pacific/Midway', instant)).toBe('2026-03-15');
  });

  it('handles the CET→CEST DST transition', () => {
    // Europe/Prague springs forward on 2026-03-29 02:00 local.
    // 2026-03-28 23:30 UTC is 00:30 local on the 29th (CET, +1).
    expect(todayInTz('Europe/Prague', new Date('2026-03-28T23:30:00Z'))).toBe('2026-03-29');
    // 2026-03-29 22:30 UTC is 00:30 local on the 30th (CEST, +2).
    expect(todayInTz('Europe/Prague', new Date('2026-03-29T22:30:00Z'))).toBe('2026-03-30');
    // Same UTC hour before the transition would still be the 29th.
    expect(todayInTz('Europe/Prague', new Date('2026-03-29T21:30:00Z'))).toBe('2026-03-29');
  });
});

describe('addDays', () => {
  it('crosses month and year boundaries', () => {
    expect(addDays('2026-01-31', 1)).toBe('2026-02-01');
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
  });

  it('handles leap years', () => {
    expect(addDays('2028-02-28', 1)).toBe('2028-02-29');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
  });
});
