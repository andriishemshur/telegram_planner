import { Hono } from 'hono';
import { todayInTz } from '../lib/dates';
import { computeStreak } from '../lib/streak';
import { parseHomeLayout, projectToApi, taskToApi } from '../lib/serialize';
import { DEFAULT_HOME_LAYOUT } from '../../shared/home';
import type { TaskRow } from '../db/scoped';
import type { AuthVars } from '../auth/middleware';
import type { Env } from '../index';

export const homeRoutes = new Hono<{ Bindings: Env; Variables: AuthVars }>();

const SECTION_LIMIT = 15;
const SHORT_LIMIT = 5;
const STREAK_WINDOW_DAYS = 120;

/**
 * The landing screen's whole payload in one request.
 *
 * Deliberately one endpoint rather than several parallel list calls: the
 * sections need to agree on a single notion of "today" and to de-duplicate
 * against each other, and both of those are the server's job. Sections claim
 * tasks in priority order, so nothing is ever listed twice.
 */
homeRoutes.get('/', async (c) => {
  const user = c.get('user');
  const data = c.get('data');
  const today = todayInTz(user.timezone);
  const streakSince = Date.now() - STREAK_WINDOW_DAYS * 24 * 60 * 60 * 1000;

  const [overdue, dueToday, quick, high, undated, projectRows, completions, counts] =
    await Promise.all([
      data.tasks.list({ due: 'overdue', open: true, limit: SECTION_LIMIT, today }),
      data.tasks.list({ due: 'today', open: true, limit: SECTION_LIMIT, today }),
      // Over-fetch the discretionary sections: some rows get claimed by an
      // earlier section and dropped below.
      data.tasks.list({ quick: true, open: true, limit: SECTION_LIMIT + SHORT_LIMIT, today }),
      data.tasks.list({ priority: 'high', open: true, limit: SECTION_LIMIT + SHORT_LIMIT, today }),
      data.tasks.list({ undated: true, open: true, limit: SECTION_LIMIT * 2, today }),
      data.projects.list({ status: 'active' }),
      data.tasks.completionsSince(streakSince),
      data.counts(today),
    ]);

  // Each task belongs to exactly one section. Urgency wins, then the
  // discretionary sections in the order they appear on screen.
  const claimed = new Set<string>();
  const claim = (rows: TaskRow[], limit: number): TaskRow[] => {
    const out: TaskRow[] = [];
    for (const t of rows) {
      if (claimed.has(t.id)) continue;
      claimed.add(t.id);
      out.push(t);
      if (out.length === limit) break;
    }
    return out;
  };

  const overdueOut = claim(overdue, SECTION_LIMIT);
  const dueTodayOut = claim(dueToday, SECTION_LIMIT);
  const quickOut = claim(quick, SHORT_LIMIT);
  const highOut = claim(high, SHORT_LIMIT);
  const undatedOut = claim(undated, SECTION_LIMIT);

  const progress = await data.projects.taskProgress(projectRows.map((p) => p.id));

  return c.json({
    overdue: overdueOut.map(taskToApi),
    dueToday: dueTodayOut.map(taskToApi),
    quickWins: quickOut.map(taskToApi),
    highPriority: highOut.map(taskToApi),
    noDate: undatedOut.map(taskToApi),
    projects: projectRows.map((p) => ({
      ...projectToApi(p),
      progress: progress.get(p.id) ?? { done: 0, total: 0 },
    })),
    streak: computeStreak(completions, user.timezone),
    counts,
    today,
    layout: parseHomeLayout(user.homeLayout) ?? DEFAULT_HOME_LAYOUT,
  });
});
