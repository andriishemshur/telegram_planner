import type { ApiHome, HomeSectionId } from '@shared/types';

/**
 * The catalogue of things Home can show — structure and emptiness rules only.
 * Titles/hints live in the i18n catalogue (`t.sections[id]`), keyed by the
 * same id.
 */
export type SectionId = HomeSectionId;

export type SectionDef = {
  id: SectionId;
  /** Tailwind class for the heading, when it should read as urgent. */
  accent?: string;
  /** Nothing to show → the section renders nothing at all. */
  isEmpty: (home: ApiHome) => boolean;
};

export const SECTIONS: Record<SectionId, SectionDef> = {
  overdue: { id: 'overdue', accent: 'text-fg', isEmpty: (h) => h.overdue.length === 0 },
  dueToday: { id: 'dueToday', isEmpty: (h) => h.dueToday.length === 0 },
  quickWins: { id: 'quickWins', isEmpty: (h) => h.quickWins.length === 0 },
  highPriority: { id: 'highPriority', isEmpty: (h) => h.highPriority.length === 0 },
  noDate: { id: 'noDate', isEmpty: (h) => h.noDate.length === 0 },
  projects: { id: 'projects', isEmpty: (h) => h.projects.length === 0 },
  inbox: { id: 'inbox', isEmpty: (h) => h.counts.inboxNew === 0 },
};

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
