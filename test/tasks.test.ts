import { beforeAll, describe, expect, it } from 'vitest';
import { env } from 'cloudflare:test';
import { clientFor, type ApiClient } from './helpers';
import type { ApiTask } from '../shared/types';

let c: ApiClient;

beforeAll(async () => {
  c = await clientFor({ id: 444, first_name: 'Tasks' });
});

async function newTask(fields: Record<string, unknown>): Promise<ApiTask> {
  const res = await c.post('/api/tasks', { title: 'task', ...fields });
  expect(res.status).toBe(201);
  return ((await res.json()) as { task: ApiTask }).task;
}

describe('status ↔ completed_at invariant', () => {
  it('stamps completedAt on done, clears it on the way back', async () => {
    const task = await newTask({ title: 'invariant' });
    expect(task.completedAt).toBeNull();

    const done = await c.patch(`/api/tasks/${task.id}`, { status: 'done' });
    const doneBody = (await done.json()) as { task: ApiTask };
    expect(doneBody.task.status).toBe('done');
    expect(doneBody.task.completedAt).not.toBeNull();

    const undone = await c.patch(`/api/tasks/${task.id}`, { status: 'todo' });
    const undoneBody = (await undone.json()) as { task: ApiTask };
    expect(undoneBody.task.completedAt).toBeNull();
  });

  it('a task created as done gets completedAt immediately', async () => {
    const task = await newTask({ title: 'born done', status: 'done' });
    expect(task.completedAt).not.toBeNull();
  });
});

describe('PATCH semantics', () => {
  it('distinguishes "absent" (unchanged) from explicit null (cleared)', async () => {
    const task = await newTask({ title: 'patch me', dueDate: '2030-06-01', notes: 'keep' });

    const unrelated = await c.patch(`/api/tasks/${task.id}`, { priority: 'high' });
    const after1 = ((await unrelated.json()) as { task: ApiTask }).task;
    expect(after1.dueDate).toBe('2030-06-01');
    expect(after1.notes).toBe('keep');

    const cleared = await c.patch(`/api/tasks/${task.id}`, { dueDate: null });
    const after2 = ((await cleared.json()) as { task: ApiTask }).task;
    expect(after2.dueDate).toBeNull();
    expect(after2.notes).toBe('keep');
  });

  it('rejects unknown fields and bad enum values', async () => {
    const task = await newTask({ title: 'strict' });
    expect((await c.patch(`/api/tasks/${task.id}`, { statuss: 'done' })).status).toBe(422);
    expect((await c.patch(`/api/tasks/${task.id}`, { priority: 'urgent' })).status).toBe(422);
    expect((await c.patch(`/api/tasks/${task.id}`, { dueDate: 'tomorrow' })).status).toBe(422);
  });

  it('gives a specific, actionable reason for a missing title — not a generic failure', async () => {
    const res = await c.post('/api/tasks', { title: '   ' });
    expect(res.status).toBe(422);
    const body = (await res.json()) as { error: { code: string; message: string; details: unknown } };
    expect(body.error.code).toBe('validation_failed');
    expect(body.error.message).toBe('Title is required');
    expect(body.error.message).not.toMatch(/request failed validation/i);
    expect(body.error.details).toBeDefined();
  });

  it('names the field for a non-title validation failure', async () => {
    const res = await c.post('/api/tasks', { title: 'ok', notes: 'x'.repeat(10_001) });
    expect(res.status).toBe(422);
    const body = (await res.json()) as { error: { message: string } };
    expect(body.error.message).toMatch(/^Notes:/);
  });
});

describe('filters and sorting', () => {
  it('due filters use the user timezone concept of today', async () => {
    const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Prague' }).format(new Date());
    const overdue = await newTask({ title: 'yesterday task', dueDate: '2020-01-01' });
    const todayTask = await newTask({ title: 'today task', dueDate: today });

    const overdueRes = await c.get('/api/tasks?due=overdue');
    const overdueIds = ((await overdueRes.json()) as { items: ApiTask[] }).items.map((t) => t.id);
    expect(overdueIds).toContain(overdue.id);
    expect(overdueIds).not.toContain(todayTask.id);

    const todayRes = await c.get('/api/tasks?due=today');
    const todayIds = ((await todayRes.json()) as { items: ApiTask[] }).items.map((t) => t.id);
    expect(todayIds).toContain(todayTask.id);
    expect(todayIds).not.toContain(overdue.id);
  });

  it('sorts due date ascending with NULLs last, then priority', async () => {
    const cc = await clientFor({ id: 445, first_name: 'Sorting' });
    const mk = async (fields: Record<string, unknown>) => {
      const res = await cc.post('/api/tasks', { title: 'sort', ...fields });
      return ((await res.json()) as { task: ApiTask }).task;
    };
    const noDue = await mk({ priority: 'high' });
    const late = await mk({ dueDate: '2031-01-01', priority: 'low' });
    const soonLow = await mk({ dueDate: '2030-01-01', priority: 'low' });
    const soonHigh = await mk({ dueDate: '2030-01-01', priority: 'high' });

    const res = await cc.get('/api/tasks');
    const ids = ((await res.json()) as { items: ApiTask[] }).items.map((t) => t.id);
    expect(ids).toEqual([soonHigh.id, soonLow.id, late.id, noDue.id]);
  });

  it('free-text search matches title and notes, escaping wildcards', async () => {
    const needle = await newTask({ title: 'find the unicorn' });
    const noise = await newTask({ title: 'nothing here' });
    const res = await c.get('/api/tasks?q=unicorn');
    const ids = ((await res.json()) as { items: ApiTask[] }).items.map((t) => t.id);
    expect(ids).toContain(needle.id);
    expect(ids).not.toContain(noise.id);

    const literal = await c.get('/api/tasks?q=100%25');
    expect(literal.status).toBe(200);
  });

  it('filters by project', async () => {
    const proj = await c.post('/api/projects', { title: 'filter project' });
    const projectId = ((await proj.json()) as { project: { id: string } }).project.id;
    const inProject = await newTask({ title: 'in project', projectId });
    const res = await c.get(`/api/tasks?projectId=${projectId}`);
    const ids = ((await res.json()) as { items: ApiTask[] }).items.map((t) => t.id);
    expect(ids).toEqual([inProject.id]);
  });
});

describe('projects interplay', () => {
  it('deleting a project detaches its tasks instead of deleting them', async () => {
    const proj = await c.post('/api/projects', { title: 'doomed project' });
    const projectId = ((await proj.json()) as { project: { id: string } }).project.id;
    const task = await newTask({ title: 'survivor', projectId });

    expect((await c.del(`/api/projects/${projectId}`)).status).toBe(200);

    const after = await c.get(`/api/tasks/${task.id}`);
    expect(after.status).toBe(200);
    const body = (await after.json()) as { task: ApiTask };
    expect(body.task.projectId).toBeNull();
  });
});

describe('encryption at rest', () => {
  it('stores title and notes as ciphertext, never plaintext, in the database', async () => {
    const task = await newTask({
      title: 'a genuinely private title',
      notes: 'notes nobody but the API should be able to read',
    });

    const { results } = await env.DB.prepare('select title, notes from tasks where id = ?1')
      .bind(task.id)
      .all<{ title: string; notes: string }>();
    const raw = results[0]!;

    expect(raw.title).not.toBe('a genuinely private title');
    expect(raw.title).toMatch(/^v1:/);
    expect(raw.notes).not.toBe('notes nobody but the API should be able to read');
    expect(raw.notes).toMatch(/^v1:/);

    // The API path (which is what every real client uses) still sees plaintext.
    expect(task.title).toBe('a genuinely private title');
    expect(task.notes).toBe('notes nobody but the API should be able to read');
  });

  it('still finds a task by search after content is re-encrypted with a fresh IV each write', async () => {
    const task = await newTask({ title: 'searchable ciphertext target' });
    await c.patch(`/api/tasks/${task.id}`, { notes: 'unrelated update' });

    const res = await c.get('/api/tasks?q=searchable');
    const ids = ((await res.json()) as { items: ApiTask[] }).items.map((t) => t.id);
    expect(ids).toContain(task.id);
  });
});
