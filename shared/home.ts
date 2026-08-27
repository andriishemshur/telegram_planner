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

// Section titles/hints are localised in the Mini App's i18n catalogue
// (`web/src/i18n/*` → `t.sections[id]`), keyed by these same ids.
