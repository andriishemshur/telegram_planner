import { addDays, todayInTz } from './dates';

export type Streak = {
  /** Consecutive days, ending today or yesterday, with at least one completion. */
  days: number;
  /** Whether something has already been completed today. */
  completedToday: boolean;
};

/**
 * Consecutive-day completion streak, counted in the user's own timezone.
 *
 * A streak survives today being empty — it only breaks once a whole day passes
 * with nothing done. Otherwise the number would read as 0 every morning before
 * the user's first completion, which punishes them for waking up.
 */
export function computeStreak(
  completionsMs: number[],
  timezone: string,
  now: Date = new Date(),
): Streak {
  const today = todayInTz(timezone, now);
  const activeDays = new Set(completionsMs.map((ms) => todayInTz(timezone, new Date(ms))));
  const completedToday = activeDays.has(today);

  // Anchor on today if it counts, otherwise yesterday — a day that hasn't
  // finished yet shouldn't end a streak.
  let cursor = completedToday ? today : addDays(today, -1);
  if (!activeDays.has(cursor)) return { days: 0, completedToday };

  let days = 0;
  while (activeDays.has(cursor)) {
    days += 1;
    cursor = addDays(cursor, -1);
  }
  return { days, completedToday };
}
