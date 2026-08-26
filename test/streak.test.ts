import { describe, expect, it } from 'vitest';
import { computeStreak } from '../src/lib/streak';

const TZ = 'Europe/Prague';
// 12:00 local on each day, so the timezone conversion is unambiguous
const at = (date: string) => new Date(`${date}T10:00:00Z`).getTime();
const now = new Date('2026-08-26T10:00:00Z');

describe('computeStreak', () => {
  it('counts consecutive days ending today', () => {
    const s = computeStreak([at('2026-08-26'), at('2026-08-25'), at('2026-08-24')], TZ, now);
    expect(s).toEqual({ days: 3, completedToday: true });
  });

  it('keeps the streak alive on a day with nothing done yet', () => {
    // Nothing today, but yesterday and the day before count — the day isn't over.
    const s = computeStreak([at('2026-08-25'), at('2026-08-24')], TZ, now);
    expect(s).toEqual({ days: 2, completedToday: false });
  });

  it('breaks once a whole day passes with nothing done', () => {
    // Newest completion is two days old: yesterday was genuinely empty.
    const s = computeStreak([at('2026-08-24'), at('2026-08-23')], TZ, now);
    expect(s).toEqual({ days: 0, completedToday: false });
  });

  it('ignores gaps further back', () => {
    const s = computeStreak(
      [at('2026-08-26'), at('2026-08-25'), at('2026-08-22'), at('2026-08-21')],
      TZ,
      now,
    );
    expect(s.days).toBe(2);
  });

  it('counts several completions on one day once', () => {
    const s = computeStreak(
      [at('2026-08-26'), at('2026-08-26'), at('2026-08-26'), at('2026-08-25')],
      TZ,
      now,
    );
    expect(s.days).toBe(2);
  });

  it('is zero with no completions at all', () => {
    expect(computeStreak([], TZ, now)).toEqual({ days: 0, completedToday: false });
  });

  it('buckets by the user timezone, not UTC', () => {
    // 23:30 UTC on the 25th is already the 26th in Prague (+2 in summer).
    const lateNightUtc = new Date('2026-08-25T23:30:00Z').getTime();
    expect(computeStreak([lateNightUtc], TZ, now).completedToday).toBe(true);
    expect(computeStreak([lateNightUtc], 'UTC', now).completedToday).toBe(false);
  });
});
