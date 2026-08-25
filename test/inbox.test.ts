import { beforeAll, describe, expect, it } from 'vitest';
import { clientFor, type ApiClient } from './helpers';
import type { ApiInboxItem, ApiProject, ApiTask } from '../shared/types';

let c: ApiClient;

beforeAll(async () => {
  c = await clientFor({ id: 333, first_name: 'Inbox' });
});

async function newItem(title = 'Try the new café', body: string | null = 'the one on the corner') {
  const res = await c.post('/api/inbox', { title, body });
  expect(res.status).toBe(201);
  return ((await res.json()) as { item: ApiInboxItem }).item;
}

describe('inbox', () => {
  it('creates and lists items newest-first', async () => {
    const first = await newItem('older');
    const second = await newItem('newer');
    const res = await c.get('/api/inbox');
    const { items } = (await res.json()) as { items: ApiInboxItem[] };
    const ids = items.map((i) => i.id);
    expect(ids.indexOf(second.id)).toBeLessThan(ids.indexOf(first.id));
  });

  it('converts to a task: entity created, item processed and linked', async () => {
    const item = await newItem();
    const res = await c.post(`/api/inbox/${item.id}/convert`, {
      target: 'task',
      priority: 'high',
      dueDate: '2030-01-15',
    });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { item: ApiInboxItem; task: ApiTask };
    expect(body.task.title).toBe(item.title);
    expect(body.task.notes).toBe(item.body);
    expect(body.task.priority).toBe('high');
    expect(body.task.dueDate).toBe('2030-01-15');
    expect(body.item.status).toBe('processed');
    expect(body.item.convertedTaskId).toBe(body.task.id);
    expect(body.item.processedAt).not.toBeNull();
  });

  it('is idempotent: second convert returns 409 with the existing link', async () => {
    const item = await newItem();
    const first = await c.post(`/api/inbox/${item.id}/convert`, { target: 'task' });
    const { task } = (await first.json()) as { task: ApiTask };

    const second = await c.post(`/api/inbox/${item.id}/convert`, { target: 'task' });
    expect(second.status).toBe(409);
    const body = (await second.json()) as {
      error: { code: string; details: { convertedTaskId: string } };
    };
    expect(body.error.code).toBe('already_processed');
    expect(body.error.details.convertedTaskId).toBe(task.id);
  });

  it('converts to a project, body becoming the goal', async () => {
    const item = await newItem('Plan the move', 'three months, new flat');
    const res = await c.post(`/api/inbox/${item.id}/convert`, { target: 'project' });
    expect(res.status).toBe(201);
    const body = (await res.json()) as { item: ApiInboxItem; project: ApiProject };
    expect(body.project.title).toBe('Plan the move');
    expect(body.project.goal).toBe('three months, new flat');
    expect(body.item.convertedProjectId).toBe(body.project.id);
  });

  it('changes type without converting', async () => {
    const item = await newItem();
    const res = await c.patch(`/api/inbox/${item.id}`, { type: 'idea' });
    const body = (await res.json()) as { item: ApiInboxItem };
    expect(body.item.type).toBe('idea');
    expect(body.item.status).toBe('new');
  });

  it('soft delete removes the item from lists and later reads', async () => {
    const item = await newItem();
    expect((await c.del(`/api/inbox/${item.id}`)).status).toBe(200);
    expect((await c.patch(`/api/inbox/${item.id}`, { title: 'x' })).status).toBe(404);
    const list = await c.get('/api/inbox?status=all');
    const { items } = (await list.json()) as { items: ApiInboxItem[] };
    expect(items.find((i) => i.id === item.id)).toBeUndefined();
  });

  it('rejects a convert with an unknown target project', async () => {
    const item = await newItem();
    const res = await c.post(`/api/inbox/${item.id}/convert`, {
      target: 'task',
      projectId: '01SEED00000000000000000000',
    });
    expect(res.status).toBe(422);
  });

  it('paginates with a ULID cursor', async () => {
    for (let i = 0; i < 5; i++) await newItem(`page item ${i}`);
    const page1 = await c.get('/api/inbox?limit=3');
    const b1 = (await page1.json()) as { items: ApiInboxItem[]; nextCursor: string | null };
    expect(b1.items).toHaveLength(3);
    expect(b1.nextCursor).toBe(b1.items[2]!.id);
    const page2 = await c.get(`/api/inbox?limit=3&cursor=${b1.nextCursor}`);
    const b2 = (await page2.json()) as { items: ApiInboxItem[] };
    const overlap = b2.items.filter((i) => b1.items.some((j) => j.id === i.id));
    expect(overlap).toHaveLength(0);
  });
});
