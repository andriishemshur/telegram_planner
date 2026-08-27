import type { BotStrings } from '../i18n/bot';

type TaskLine = { title: string; dueDate: string | null };

/**
 * The shared "Overdue / Due today" body used by both `/today` and the morning
 * digest. Overdue is listed first with its dates; `cap` bounds the *combined*
 * line count so a huge backlog can't produce a wall of text. Returns null when
 * both lists are empty — callers decide what to say instead.
 */
export function formatTaskSections(
  t: BotStrings,
  overdue: TaskLine[],
  dueToday: TaskLine[],
  cap: number,
): string | null {
  const sections: string[] = [];

  if (overdue.length > 0) {
    const lines = overdue.slice(0, cap).map((task) => t.taskWithDate(task));
    sections.push(`${t.overdueHeading}\n${lines.join('\n')}`);
  }

  const remaining = cap - Math.min(overdue.length, cap);
  if (dueToday.length > 0 && remaining > 0) {
    const lines = dueToday.slice(0, remaining).map((task) => t.taskPlain(task));
    sections.push(`${t.dueTodayHeading}\n${lines.join('\n')}`);
  }

  return sections.length > 0 ? sections.join('\n\n') : null;
}
