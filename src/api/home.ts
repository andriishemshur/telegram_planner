import { Hono } from 'hono';
import { todayInTz } from '../lib/dates';
import { taskToApi } from '../lib/serialize';
import type { AuthVars } from '../auth/middleware';
import type { Env } from '../index';

export const homeRoutes = new Hono<{ Bindings: Env; Variables: AuthVars }>();

const SECTION_LIMIT = 15;
const QUICK_LIMIT = 5;

/**
 * The landing screen's whole payload in one request.
 *
 * Deliberately one endpoint rather than three parallel list calls: this is the
 * first screen after boot, and the sections need to agree on a single notion of
 * "today" and de-duplicate against each other — both of which are the server's
 * job, not the client's.
 */
homeRoutes.get('/', async (c) => {
  const user = c.get('user');
  const data = c.get('data');
  const today = todayInTz(user.timezone);

  const [overdue, dueToday, quick, counts] = await Promise.all([
    data.tasks.list({ due: 'overdue', limit: SECTION_LIMIT, today }),
    data.tasks.list({ due: 'today', limit: SECTION_LIMIT, today }),
    // Over-fetch: some will be dropped below as already shown above.
    data.tasks.list({ quick: true, limit: SECTION_LIMIT + QUICK_LIMIT, today }),
    data.counts(today),
  ]);

  // A task never appears twice on the screen — anything already surfaced as
  // overdue or due-today is dropped from quick wins, which exists to suggest
  // work you'd otherwise not think of.
  const alreadyShown = new Set([...overdue, ...dueToday].map((t) => t.id));
  const quickWins = quick
    .filter((t) => t.status !== 'done' && !alreadyShown.has(t.id))
    .slice(0, QUICK_LIMIT);

  return c.json({
    overdue: overdue.map(taskToApi),
    dueToday: dueToday.filter((t) => t.status !== 'done').map(taskToApi),
    quickWins: quickWins.map(taskToApi),
    counts,
    today,
  });
});
