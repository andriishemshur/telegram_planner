import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { env } from 'cloudflare:test';
import { runReminders } from '../src/cron/reminders';
import { createDb } from '../src/db/client';
import { upsertTelegramUser } from '../src/db/users';
import { scopedDb } from '../src/db/scoped';
import { importEncryptionKey } from '../src/lib/crypto';
import { processedUpdates, users } from '../src/db/schema';
import { eq } from 'drizzle-orm';

// 2026-06-15 07:00 UTC = 09:00 in Europe/Prague (CEST) — the default reminder hour
const AT_NINE_PRAGUE = new Date('2026-06-15T07:00:00Z');
const NEXT_DAY_NINE = new Date('2026-06-16T07:00:00Z');

const sent: Array<{ chat_id: string; text: string }> = [];
const realFetch = globalThis.fetch;

beforeAll(() => {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (url.includes('api.telegram.org')) {
      sent.push(JSON.parse(String(init?.body)));
      return new Response(JSON.stringify({ ok: true, result: {} }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }
    return realFetch(input as Parameters<typeof realFetch>[0], init);
  }) as typeof fetch;
});

afterAll(() => {
  globalThis.fetch = realFetch;
});

beforeEach(() => {
  sent.length = 0;
});

async function makeUser(telegramId: number) {
  const db = createDb(env.DB);
  const key = await importEncryptionKey(env.ENCRYPTION_KEY);
  const user = await upsertTelegramUser(db, { id: telegramId, first_name: 'Digest' });
  return { db, user, data: scopedDb(db, user.id, key) };
}

describe('daily digest', () => {
  it('sends exactly one digest at the reminder hour, even if cron fires twice', async () => {
    const { data } = await makeUser(801);
    await data.tasks.create({ title: 'overdue thing', dueDate: '2026-06-10' });
    await data.tasks.create({ title: 'today thing', dueDate: '2026-06-15' });

    await runReminders(env, AT_NINE_PRAGUE);
    await runReminders(env, AT_NINE_PRAGUE);
    await runReminders(env, new Date('2026-06-15T07:14:00Z'));

    const mine = sent.filter((m) => m.chat_id === '801');
    expect(mine).toHaveLength(1);
    expect(mine[0]!.text).toContain('overdue thing');
    expect(mine[0]!.text).toContain('today thing');
  });

  it('sends again the next day', async () => {
    const { data } = await makeUser(802);
    await data.tasks.create({ title: 'perpetually overdue', dueDate: '2026-06-01' });

    await runReminders(env, AT_NINE_PRAGUE);
    await runReminders(env, NEXT_DAY_NINE);
    expect(sent.filter((m) => m.chat_id === '802')).toHaveLength(2);
  });

  it('sends nothing outside the reminder hour', async () => {
    const { data } = await makeUser(803);
    await data.tasks.create({ title: 'due', dueDate: '2026-06-15' });
    await runReminders(env, new Date('2026-06-15T10:00:00Z')); // 12:00 Prague
    expect(sent.filter((m) => m.chat_id === '803')).toHaveLength(0);
  });

  it('skips the message entirely when nothing is due', async () => {
    const { db, user } = await makeUser(804);
    await runReminders(env, AT_NINE_PRAGUE);
    expect(sent.filter((m) => m.chat_id === '804')).toHaveLength(0);
    const [row] = await db.select().from(users).where(eq(users.id, user.id));
    expect(row!.lastDigestDate).toBe('2026-06-15');
  });

  it('respects reminders_enabled = false', async () => {
    const { db, user, data } = await makeUser(805);
    await data.tasks.create({ title: 'due', dueDate: '2026-06-15' });
    await db.update(users).set({ remindersEnabled: false }).where(eq(users.id, user.id));
    await runReminders(env, AT_NINE_PRAGUE);
    expect(sent.filter((m) => m.chat_id === '805')).toHaveLength(0);
  });

  it('prunes processed_updates older than 24h', async () => {
    const db = createDb(env.DB);
    const now = AT_NINE_PRAGUE.getTime();
    await db.insert(processedUpdates).values([
      { updateId: 90001, createdAt: now - 25 * 60 * 60 * 1000 },
      { updateId: 90002, createdAt: now - 1 * 60 * 60 * 1000 },
    ]);
    await runReminders(env, AT_NINE_PRAGUE);
    const rows = await db.select().from(processedUpdates);
    const ids = rows.map((r) => r.updateId);
    expect(ids).not.toContain(90001);
    expect(ids).toContain(90002);
  });
});
