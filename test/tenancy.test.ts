import { beforeAll, describe, expect, it } from 'vitest';
import { clientFor, type ApiClient } from './helpers';

// The deliverable test for "multi-user without a rewrite": user B must get 404
// (never 403, never data) for every one of user A's records, on every endpoint.

let a: ApiClient;
let b: ApiClient;
let inboxId: string;
let taskId: string;
let projectId: string;

beforeAll(async () => {
  a = await clientFor({ id: 111, first_name: 'Alice' });
  b = await clientFor({ id: 222, first_name: 'Bob' });

  const inbox = await a.post('/api/inbox', { title: 'A inbox item' });
  inboxId = ((await inbox.json()) as { item: { id: string } }).item.id;

  const project = await a.post('/api/projects', { title: 'A project' });
  projectId = ((await project.json()) as { project: { id: string } }).project.id;

  const task = await a.post('/api/tasks', { title: 'A task', projectId });
  taskId = ((await task.json()) as { task: { id: string } }).task.id;
});

describe('tenant isolation', () => {
  it('hides A records from B on every single-resource endpoint', async () => {
    const attempts: Array<Promise<Response>> = [
      b.get(`/api/tasks/${taskId}`),
      b.patch(`/api/tasks/${taskId}`, { title: 'stolen' }),
      b.del(`/api/tasks/${taskId}`),
      b.get(`/api/projects/${projectId}`),
      b.patch(`/api/projects/${projectId}`, { title: 'stolen' }),
      b.del(`/api/projects/${projectId}`),
      b.patch(`/api/inbox/${inboxId}`, { title: 'stolen' }),
      b.del(`/api/inbox/${inboxId}`),
      b.post(`/api/inbox/${inboxId}/convert`, { target: 'task' }),
    ];
    for (const res of await Promise.all(attempts)) {
      expect(res.status).toBe(404);
    }
  });

  it('excludes A records from B list endpoints', async () => {
    const [inbox, tasks, projects] = await Promise.all([
      b.get('/api/inbox?status=all'),
      b.get('/api/tasks'),
      b.get('/api/projects'),
    ]);
    for (const res of [inbox, tasks, projects]) {
      expect(res.status).toBe(200);
      const body = (await res.json()) as { items: unknown[] };
      expect(body.items).toHaveLength(0);
    }
  });

  it('keeps B from attaching tasks to A projects', async () => {
    const res = await b.post('/api/tasks', { title: 'B task', projectId });
    expect(res.status).toBe(422);
  });

  it('A still sees everything untouched', async () => {
    const task = await a.get(`/api/tasks/${taskId}`);
    expect(task.status).toBe(200);
    const body = (await task.json()) as { task: { title: string } };
    expect(body.task.title).toBe('A task');
  });
});
