import type { HomeSectionId } from './types';

/**
 * What Home shows when a user hasn't customised it — urgency first, then
 * discretionary work, then context.
 *
 * Shared rather than duplicated because the server resolves it into the
 * `/api/home` response while the settings screen needs the same list to offer
 * a "reset to default". Two copies would drift.
 */
export const DEFAULT_HOME_LAYOUT: HomeSectionId[] = [
  'overdue',
  'dueToday',
  'quickWins',
  'highPriority',
  'noDate',
  'projects',
  'inbox',
];

/** Every section, for building the settings list (including ones turned off). */
export const ALL_HOME_SECTIONS: HomeSectionId[] = [...DEFAULT_HOME_LAYOUT];

export const HOME_SECTION_LABELS: Record<HomeSectionId, { title: string; hint: string }> = {
  overdue: { title: 'Overdue', hint: 'Past its due date' },
  dueToday: { title: 'Due today', hint: 'What you committed to today' },
  quickWins: { title: 'Quick wins', hint: 'Flagged as 10–15 minutes' },
  highPriority: { title: 'High priority', hint: 'Marked high, whatever the date' },
  noDate: { title: 'No date', hint: 'Open work with no due date' },
  projects: { title: 'Active projects', hint: 'With progress bars' },
  inbox: { title: 'Inbox nudge', hint: 'A reminder of uncaptured items' },
};
