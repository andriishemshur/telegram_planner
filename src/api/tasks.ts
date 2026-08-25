import { Hono, type Context } from 'hono';
import {
  createTaskSchema,
  listTasksQuerySchema,
  patchTaskSchema,
} from '../../shared/schemas';
import { apiError, notFound } from '../lib/errors';
import { todayInTz } from '../lib/dates';
import { taskToApi } from '../lib/serialize';
import { DEFAULT_LIMIT, nextCursorOf, parseBody, parseQuery } from './helpers';
import type { AuthVars } from '../auth/middleware';
import type { Env } from '../index';

export const taskRoutes = new Hono<{ Bindings: Env; Variables: AuthVars }>();

async function checkProject(
  c: Context<{ Bindings: Env; Variables: AuthVars }>,
  projectId: string | null | undefined,
): Promise<Response | null> {
  if (!projectId) return null;
  const project = await c.get('data').projects.get(projectId);
  if (!project) {
    return apiError(c, 422, 'validation_failed', 'Unknown project', { projectId });
  }
  return null;
}

taskRoutes.get('/', async (c) => {
  const parsed = parseQuery(c, listTasksQuerySchema);
  if (!parsed.ok) return parsed.response;
  const limit = parsed.value.limit ?? DEFAULT_LIMIT;
  const items = await c.get('data').tasks.list({
    ...parsed.value,
    quick: parsed.value.quick === undefined ? undefined : parsed.value.quick === 'true',
    limit,
    today: todayInTz(c.get('user').timezone),
  });
  return c.json({ items: items.map(taskToApi), nextCursor: nextCursorOf(items, limit) });
});

taskRoutes.post('/', async (c) => {
  const parsed = await parseBody(c, createTaskSchema);
  if (!parsed.ok) return parsed.response;
  const bad = await checkProject(c, parsed.value.projectId);
  if (bad) return bad;
  const task = await c.get('data').tasks.create(parsed.value);
  return c.json({ task: taskToApi(task) }, 201);
});

taskRoutes.get('/:id', async (c) => {
  const task = await c.get('data').tasks.get(c.req.param('id'));
  if (!task) return notFound(c);
  return c.json({ task: taskToApi(task) });
});

taskRoutes.patch('/:id', async (c) => {
  const parsed = await parseBody(c, patchTaskSchema);
  if (!parsed.ok) return parsed.response;
  const bad = await checkProject(c, parsed.value.projectId);
  if (bad) return bad;
  const task = await c.get('data').tasks.update(c.req.param('id'), parsed.value);
  if (!task) return notFound(c);
  return c.json({ task: taskToApi(task) });
});

taskRoutes.delete('/:id', async (c) => {
  const deleted = await c.get('data').tasks.softDelete(c.req.param('id'));
  if (!deleted) return notFound(c);
  return c.json({ ok: true });
});
