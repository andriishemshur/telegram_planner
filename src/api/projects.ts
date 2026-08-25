import { Hono } from 'hono';
import {
  createProjectSchema,
  listProjectsQuerySchema,
  patchProjectSchema,
} from '../../shared/schemas';
import { notFound } from '../lib/errors';
import { projectToApi, taskToApi } from '../lib/serialize';
import { parseBody, parseQuery } from './helpers';
import type { AuthVars } from '../auth/middleware';
import type { Env } from '../index';

export const projectRoutes = new Hono<{ Bindings: Env; Variables: AuthVars }>();

projectRoutes.get('/', async (c) => {
  const parsed = parseQuery(c, listProjectsQuerySchema);
  if (!parsed.ok) return parsed.response;
  const data = c.get('data');
  const items = await data.projects.list(parsed.value);
  const progress = await data.projects.taskProgress(items.map((p) => p.id));
  return c.json({
    items: items.map((p) => ({
      ...projectToApi(p),
      progress: progress.get(p.id) ?? { done: 0, total: 0 },
    })),
    nextCursor: null,
  });
});

projectRoutes.post('/', async (c) => {
  const parsed = await parseBody(c, createProjectSchema);
  if (!parsed.ok) return parsed.response;
  const project = await c.get('data').projects.create(parsed.value);
  return c.json({ project: projectToApi(project) }, 201);
});

projectRoutes.get('/:id', async (c) => {
  const data = c.get('data');
  const project = await data.projects.get(c.req.param('id'));
  if (!project) return notFound(c);
  const tasks = await data.projects.tasksOf(project.id);
  return c.json({ project: projectToApi(project), tasks: tasks.map(taskToApi) });
});

projectRoutes.patch('/:id', async (c) => {
  const parsed = await parseBody(c, patchProjectSchema);
  if (!parsed.ok) return parsed.response;
  const project = await c.get('data').projects.update(c.req.param('id'), parsed.value);
  if (!project) return notFound(c);
  return c.json({ project: projectToApi(project) });
});

projectRoutes.delete('/:id', async (c) => {
  const deleted = await c.get('data').projects.softDelete(c.req.param('id'));
  if (!deleted) return notFound(c);
  return c.json({ ok: true });
});
