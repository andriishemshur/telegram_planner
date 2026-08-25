import { Hono } from 'hono';
import {
  convertInboxSchema,
  createInboxSchema,
  listInboxQuerySchema,
  patchInboxSchema,
} from '../../shared/schemas';
import { apiError, notFound } from '../lib/errors';
import { inboxToApi, projectToApi, taskToApi } from '../lib/serialize';
import { DEFAULT_LIMIT, nextCursorOf, parseBody, parseQuery } from './helpers';
import type { AuthVars } from '../auth/middleware';
import type { Env } from '../index';

export const inboxRoutes = new Hono<{ Bindings: Env; Variables: AuthVars }>();

inboxRoutes.get('/', async (c) => {
  const parsed = parseQuery(c, listInboxQuerySchema);
  if (!parsed.ok) return parsed.response;
  const limit = parsed.value.limit ?? DEFAULT_LIMIT;
  const items = await c.get('data').inbox.list({ ...parsed.value, limit });
  return c.json({ items: items.map(inboxToApi), nextCursor: nextCursorOf(items, limit) });
});

inboxRoutes.post('/', async (c) => {
  const parsed = await parseBody(c, createInboxSchema);
  if (!parsed.ok) return parsed.response;
  const item = await c.get('data').inbox.create({ ...parsed.value, source: 'miniapp' });
  return c.json({ item: inboxToApi(item) }, 201);
});

inboxRoutes.patch('/:id', async (c) => {
  const parsed = await parseBody(c, patchInboxSchema);
  if (!parsed.ok) return parsed.response;
  const item = await c.get('data').inbox.update(c.req.param('id'), parsed.value);
  if (!item) return notFound(c);
  return c.json({ item: inboxToApi(item) });
});

inboxRoutes.delete('/:id', async (c) => {
  const deleted = await c.get('data').inbox.softDelete(c.req.param('id'));
  if (!deleted) return notFound(c);
  return c.json({ ok: true });
});

inboxRoutes.post('/:id/convert', async (c) => {
  const parsed = await parseBody(c, convertInboxSchema);
  if (!parsed.ok) return parsed.response;
  const data = c.get('data');
  const item = await data.inbox.get(c.req.param('id'));
  if (!item) return notFound(c);

  if (item.status === 'processed') {
    return apiError(c, 409, 'already_processed', 'Inbox item was already converted', {
      convertedTaskId: item.convertedTaskId,
      convertedProjectId: item.convertedProjectId,
    });
  }

  const overrides = parsed.value;
  if (overrides.target === 'task') {
    if (overrides.projectId) {
      const project = await data.projects.get(overrides.projectId);
      if (!project) {
        return apiError(c, 422, 'validation_failed', 'Unknown project', { projectId: overrides.projectId });
      }
    }
    const task = await data.tasks.create({
      title: overrides.title ?? item.title,
      notes: overrides.notes !== undefined ? overrides.notes : item.body,
      priority: overrides.priority,
      dueDate: overrides.dueDate,
      projectId: overrides.projectId,
      sourceInboxId: item.id,
    });
    const updated = await data.inbox.markProcessed(item.id, { convertedTaskId: task.id });
    return c.json({ item: inboxToApi(updated!), task: taskToApi(task) }, 201);
  }

  const project = await data.projects.create({
    title: overrides.title ?? item.title,
    goal: overrides.goal !== undefined ? overrides.goal : item.body,
    dueDate: overrides.dueDate,
    notes: overrides.notes,
    sourceInboxId: item.id,
  });
  const updated = await data.inbox.markProcessed(item.id, { convertedProjectId: project.id });
  return c.json({ item: inboxToApi(updated!), project: projectToApi(project) }, 201);
});
