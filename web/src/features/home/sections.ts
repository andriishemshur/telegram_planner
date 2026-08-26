import type { ApiHome } from '@shared/types';

/**
 * The catalogue of things Home can show.
 *
 * Phase 2 turns this into per-user preferences (toggle + reorder); until then
 * `DEFAULT_SECTIONS` is the order everyone gets. Keeping the list declarative
 * now means that change is a stored array of ids, not a rewrite of HomeTab.
 */
export type SectionId =
  | 'overdue'
  | 'dueToday'
  | 'quickWins'
  | 'highPriority'
  | 'noDate'
  | 'projects'
  | 'inbox';

export type SectionDef = {
  id: SectionId;
  title: string;
  /** Tailwind class for the heading, when it should read as urgent. */
  accent?: string;
  /** Nothing to show → the section renders nothing at all. */
  isEmpty: (home: ApiHome) => boolean;
};

export const SECTIONS: Record<SectionId, SectionDef> = {
  overdue: {
    id: 'overdue',
    title: '🔴 Overdue',
    accent: 'text-danger',
    isEmpty: (h) => h.overdue.length === 0,
  },
  dueToday: {
    id: 'dueToday',
    title: '📅 Due today',
    isEmpty: (h) => h.dueToday.length === 0,
  },
  quickWins: {
    id: 'quickWins',
    title: '⚡ Quick wins — 10–15 min',
    isEmpty: (h) => h.quickWins.length === 0,
  },
  highPriority: {
    id: 'highPriority',
    title: '❗ High priority',
    isEmpty: (h) => h.highPriority.length === 0,
  },
  noDate: {
    id: 'noDate',
    title: '📋 No date',
    isEmpty: (h) => h.noDate.length === 0,
  },
  projects: {
    id: 'projects',
    title: '📁 Active projects',
    isEmpty: (h) => h.projects.length === 0,
  },
  inbox: {
    id: 'inbox',
    title: '📥 Inbox',
    isEmpty: (h) => h.counts.inboxNew === 0,
  },
};

/** Urgency first, then discretionary work, then context. */
export const DEFAULT_SECTIONS: SectionId[] = [
  'overdue',
  'dueToday',
  'quickWins',
  'highPriority',
  'noDate',
  'projects',
  'inbox',
];

export function tasksFor(home: ApiHome, id: SectionId) {
  switch (id) {
    case 'overdue':
      return home.overdue;
    case 'dueToday':
      return home.dueToday;
    case 'quickWins':
      return home.quickWins;
    case 'highPriority':
      return home.highPriority;
    case 'noDate':
      return home.noDate;
    default:
      return [];
  }
}
