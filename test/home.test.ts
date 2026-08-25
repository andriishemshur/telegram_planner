import { beforeAll, describe, expect, it } from 'vitest';
import { apiFetch, clientFor, type ApiClient } from './helpers';
import type { ApiHome, ApiTask } from '../shared/types';

const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Prague' }).format(new Date());
const yesterday = new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/Prague' }).format(
  new Date(Date.now() - 24 * 60 * 60 * 1000),
);

let c: ApiClient;

async function mk(fields: Record<string, unknown>): Promise<ApiTask> {
  const res = await c.post('/api/tasks', { title: 'task', ...fields });
  expect(res.status).toBe(201);
  return ((await res.json()) as { task: ApiTask }).task;
}

async function home(client: ApiClient = c): Promise<ApiHome> {
  const res = await client.get('/api/home');
  expect(res.status).toBe(200);
  return (await res.json()) as ApiHome;
}

describe('quick flag', () => {
  beforeAll(async () => {
    c = await clientFor({ id: 1001, first_name: 'Home' });
  });

  it('defaults to false and round-trips through create and patch', async () => {
    const plain = await mk({ title: 'normal task' });
    expect(plain.quick).toBe(false);

    const quick = await mk({ title: 'quick task', quick: true });
    expect(quick.quick).toBe(true);

    const res = await c.patch(`/api/tasks/${plain.id}`, { quick: true });
    expect(((await res.json()) as { task: ApiTask }).task.quick).toBe(true);
  });

  it('filters the task list', async () => {
    const cc = await clientFor({ id: 1002, first_name: 'Filter' });
    const q = await (async () => {
      const r = await cc.post('/api/tasks', { title: 'quick one', quick: true });
      return ((await r.json()) as { task: ApiTask }).task;
    })();
    await cc.post('/api/tasks', { title: 'slow one' });

    const res = await cc.get('/api/tasks?quick=true');
    const ids = ((await res.json()) as { items: ApiTask[] }).items.map((t) => t.id);
    expect(ids).toEqual([q.id]);
  });

  it('rejects a non-boolean quick value', async () => {
    const res = await c.post('/api/tasks', { title: 'bad', quick: 'yes' });
    expect(res.status).toBe(422);
  });
});

describe('/api/home', () => {
  it('groups overdue, due-today and quick wins', async () => {
    const cc = await clientFor({ id: 1003, first_name: 'Dash' });
    c = cc;
    const overdue = await mk({ title: 'overdue thing', dueDate: yesterday });
    const todayTask = await mk({ title: 'today thing', dueDate: today });
    const quickWin = await mk({ title: 'quick win', quick: true });
    const plain = await mk({ title: 'someday thing' });

    const h = await home(cc);
    expect(h.today).toBe(today);
    expect(h.overdue.map((t) => t.id)).toEqual([overdue.id]);
    expect(h.dueToday.map((t) => t.id)).toEqual([todayTask.id]);
    expect(h.quickWins.map((t) => t.id)).toEqual([quickWin.id]);
    // untagged, undated work belongs to no section
    expect([...h.overdue, ...h.dueToday, ...h.quickWins].map((t) => t.id)).not.toContain(plain.id);
  });

  it('never shows the same task in two sections', async () => {
    const cc = await clientFor({ id: 1004, first_name: 'Dedup' });
    c = cc;
    const both = await mk({ title: 'quick and overdue', quick: true, dueDate: yesterday });

    const h = await home(cc);
    expect(h.overdue.map((t) => t.id)).toContain(both.id);
    expect(h.quickWins.map((t) => t.id)).not.toContain(both.id);
  });

  it('excludes completed tasks from every section', async () => {
    const cc = await clientFor({ id: 1005, first_name: 'Done' });
    c = cc;
    const q = await mk({ title: 'finished quick', quick: true });
    const d = await mk({ title: 'finished today', dueDate: today });
    await cc.patch(`/api/tasks/${q.id}`, { status: 'done' });
    await cc.patch(`/api/tasks/${d.id}`, { status: 'done' });

    const h = await home(cc);
    const all = [...h.overdue, ...h.dueToday, ...h.quickWins].map((t) => t.id);
    expect(all).not.toContain(q.id);
    expect(all).not.toContain(d.id);
  });

  it('returns empty sections rather than failing for a new user', async () => {
    const fresh = await clientFor({ id: 1006, first_name: 'Empty' });
    const h = await home(fresh);
    expect(h.overdue).toEqual([]);
    expect(h.dueToday).toEqual([]);
    expect(h.quickWins).toEqual([]);
    expect(h.counts.inboxNew).toBe(0);
  });

  it('is scoped to the authenticated user', async () => {
    const a = await clientFor({ id: 1007, first_name: 'A' });
    const b = await clientFor({ id: 1008, first_name: 'B' });
    c = a;
    await mk({ title: "A's quick win", quick: true });

    const hb = await home(b);
    expect([...hb.overdue, ...hb.dueToday, ...hb.quickWins]).toHaveLength(0);
  });

  it('requires authentication', async () => {
    const res = await apiFetch(null, '/api/home');
    expect(res.status).toBe(401);
  });
});
