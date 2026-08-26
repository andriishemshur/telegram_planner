import { beforeAll, describe, expect, it } from 'vitest';
import { clientFor, type ApiClient } from './helpers';
import type { ApiHome, ApiMe, ApiUser } from '../shared/types';
import { DEFAULT_HOME_LAYOUT } from '../shared/home';

let c: ApiClient;

beforeAll(async () => {
  c = await clientFor({ id: 1201, first_name: 'Layout' });
});

const userOf = async (res: Response) => ((await res.json()) as { user: ApiUser }).user;

describe('home layout preference', () => {
  it('starts unset and resolves to the default', async () => {
    const me = (await (await c.get('/api/me')).json()) as ApiMe;
    expect(me.user.homeLayout).toBeNull();

    const home = (await (await c.get('/api/home')).json()) as ApiHome;
    expect(home.layout).toEqual(DEFAULT_HOME_LAYOUT);
  });

  it('saves a custom order and reflects it on the dashboard', async () => {
    const custom = ['dueToday', 'overdue', 'inbox'] as const;
    const saved = await userOf(await c.patch('/api/me', { homeLayout: custom }));
    expect(saved.homeLayout).toEqual(custom);

    const home = (await (await c.get('/api/home')).json()) as ApiHome;
    expect(home.layout).toEqual(custom);
  });

  it('accepts an empty layout — every section switched off is a valid choice', async () => {
    const saved = await userOf(await c.patch('/api/me', { homeLayout: [] }));
    expect(saved.homeLayout).toEqual([]);
  });

  it('restores the default when set back to null', async () => {
    await c.patch('/api/me', { homeLayout: ['inbox'] });
    const saved = await userOf(await c.patch('/api/me', { homeLayout: null }));
    expect(saved.homeLayout).toBeNull();

    const home = (await (await c.get('/api/home')).json()) as ApiHome;
    expect(home.layout).toEqual(DEFAULT_HOME_LAYOUT);
  });

  it('rejects unknown sections and duplicates', async () => {
    expect((await c.patch('/api/me', { homeLayout: ['nope'] })).status).toBe(422);
    expect(
      (await c.patch('/api/me', { homeLayout: ['inbox', 'inbox'] })).status,
    ).toBe(422);
    expect((await c.patch('/api/me', { homeLayout: 'inbox' })).status).toBe(422);
  });

  it('leaves the layout alone when patching an unrelated setting', async () => {
    await c.patch('/api/me', { homeLayout: ['overdue'] });
    const saved = await userOf(await c.patch('/api/me', { reminderHour: 7 }));
    expect(saved.reminderHour).toBe(7);
    expect(saved.homeLayout).toEqual(['overdue']);
  });

  it('keeps layouts private to each user', async () => {
    const other = await clientFor({ id: 1202, first_name: 'Other' });
    await c.patch('/api/me', { homeLayout: ['inbox'] });

    const theirs = (await (await other.get('/api/me')).json()) as ApiMe;
    expect(theirs.user.homeLayout).toBeNull();
  });
});
