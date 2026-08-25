import { describe, expect, it } from 'vitest';
import { env } from 'cloudflare:test';
import { createDb } from '../src/db/client';
import { upsertTelegramUser } from '../src/db/users';

const db = createDb(env.DB);
const HOUR = 60 * 60 * 1000;

describe('user resolution writes only when needed', () => {
  it('creates the user on first contact', async () => {
    const t0 = Date.now();
    const user = await upsertTelegramUser(db, { id: 901, first_name: 'New' }, t0);
    expect(user.telegramId).toBe('901');
    expect(user.firstName).toBe('New');
    expect(user.createdAt).toBe(t0);
  });

  it('skips the write when nothing changed and last_seen is fresh', async () => {
    const t0 = Date.now();
    const first = await upsertTelegramUser(db, { id: 902, first_name: 'Same' }, t0);

    // ten minutes later, identical profile — should be a pure read
    const second = await upsertTelegramUser(db, { id: 902, first_name: 'Same' }, t0 + 10 * 60_000);

    expect(second.id).toBe(first.id);
    expect(second.updatedAt).toBe(first.updatedAt);
    expect(second.lastSeenAt).toBe(first.lastSeenAt);
  });

  it('writes when the Telegram profile changed', async () => {
    const t0 = Date.now();
    const first = await upsertTelegramUser(db, { id: 903, first_name: 'Old', username: 'old' }, t0);
    const second = await upsertTelegramUser(
      db,
      { id: 903, first_name: 'Old', username: 'renamed' },
      t0 + 60_000,
    );

    expect(second.id).toBe(first.id);
    expect(second.username).toBe('renamed');
    expect(second.updatedAt).toBe(t0 + 60_000);
  });

  it('refreshes last_seen once it goes stale', async () => {
    const t0 = Date.now();
    const first = await upsertTelegramUser(db, { id: 904, first_name: 'Stale' }, t0);
    const later = t0 + HOUR + 60_000;
    const second = await upsertTelegramUser(db, { id: 904, first_name: 'Stale' }, later);

    expect(second.id).toBe(first.id);
    expect(second.lastSeenAt).toBe(later);
  });

  it('keeps one row per telegram id across many calls', async () => {
    const t0 = Date.now();
    for (let i = 0; i < 5; i++) {
      await upsertTelegramUser(db, { id: 905, first_name: 'Repeat' }, t0 + i * 1000);
    }
    const { results } = await env.DB.prepare(
      'select count(*) as n from users where telegram_id = ?1',
    )
      .bind('905')
      .all<{ n: number }>();
    expect(results[0]!.n).toBe(1);
  });
});
