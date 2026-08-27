import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { env } from 'cloudflare:test';
import { runBackup } from '../src/cron/backup';
import type { Env } from '../src/index';

const SIGNED_URL = 'https://r2.example/signed/planner-dump.sql';
const DUMP_SQL = 'PRAGMA defer_foreign_keys=TRUE;\nINSERT INTO users VALUES (1);\n';

// A configured env — the test wrangler.jsonc gives us BACKUPS, the rest we inject.
const configured: Env = {
  ...env,
  CF_API_TOKEN: 'test-cf-token',
  CF_ACCOUNT_ID: 'test-account',
  D1_DATABASE_ID: 'test-db-id',
  OWNER_TELEGRAM_ID: '999',
};

const telegramCalls: Array<{ chat_id: string; text: string }> = [];
let exportAttempts = 0;
let exportBehaviour: 'ok' | 'processing-then-ok' | 'api-error' = 'processing-then-ok';

const realFetch = globalThis.fetch;

beforeAll(() => {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;

    if (url.includes('api.cloudflare.com')) {
      exportAttempts++;
      if (exportBehaviour === 'api-error') {
        return Response.json({ success: false, errors: [{ message: 'Invalid API token' }] }, { status: 403 });
      }
      const isFirst = exportBehaviour === 'processing-then-ok' && exportAttempts === 1;
      if (isFirst) {
        return Response.json({ success: true, result: { status: 'processing', at_bookmark: 'bm-1' } });
      }
      return Response.json({
        success: true,
        result: { status: 'complete', result: { filename: 'x.sql', signed_url: SIGNED_URL } },
      });
    }

    if (url === SIGNED_URL) {
      return new Response(DUMP_SQL, { headers: { 'Content-Type': 'application/sql' } });
    }

    if (url.includes('api.telegram.org')) {
      telegramCalls.push(JSON.parse(String(init?.body)));
      return Response.json({ ok: true, result: {} });
    }

    return realFetch(input as Parameters<typeof realFetch>[0], init);
  }) as typeof fetch;
});

afterAll(() => {
  globalThis.fetch = realFetch;
});

beforeEach(() => {
  telegramCalls.length = 0;
  exportAttempts = 0;
  exportBehaviour = 'processing-then-ok';
});

afterEach(async () => {
  const listed = await env.BACKUPS!.list({ prefix: 'backups/' });
  for (const o of listed.objects) await env.BACKUPS!.delete(o.key);
});

describe('weekly backup', () => {
  it('exports, polls until complete, and stores the dump in R2', async () => {
    const now = new Date('2026-08-31T04:00:00Z'); // a Monday
    await runBackup(configured, now);

    expect(exportAttempts).toBe(2); // processing, then complete

    const key = 'backups/test-db-id/2026-08-31T0400Z.sql';
    const stored = await env.BACKUPS!.get(key);
    expect(stored).not.toBeNull();
    expect(await stored!.text()).toBe(DUMP_SQL);
    expect(telegramCalls).toHaveLength(0);
  });

  it('does nothing (but logs) when the backup is not configured', async () => {
    const now = new Date('2026-08-31T04:00:00Z');
    await runBackup({ ...configured, CF_API_TOKEN: undefined }, now);

    expect(exportAttempts).toBe(0);
    const listed = await env.BACKUPS!.list({ prefix: 'backups/' });
    expect(listed.objects).toHaveLength(0);
  });

  it('alerts the owner and stores nothing when the export API rejects the token', async () => {
    exportBehaviour = 'api-error';
    const now = new Date('2026-08-31T04:00:00Z');
    await runBackup(configured, now);

    const listed = await env.BACKUPS!.list({ prefix: 'backups/' });
    expect(listed.objects).toHaveLength(0);
    expect(telegramCalls).toHaveLength(1);
    expect(telegramCalls[0]!.chat_id).toBe('999');
    expect(telegramCalls[0]!.text).toContain('Invalid API token');
  });

  it('prunes backups past the retention window but keeps the most recent MIN_KEEP', async () => {
    const prefix = 'backups/test-db-id/';
    // 12 daily backups ending 2026-05-01 — all well over 90 days before the run
    for (let d = 1; d <= 12; d++) {
      const day = String(d).padStart(2, '0');
      await env.BACKUPS!.put(`${prefix}2026-04-${day}T0400Z.sql`, 'old');
    }
    // plus one unrelated object that must never be touched
    await env.BACKUPS!.put(`${prefix}notes.txt`, 'keep me');

    const now = new Date('2026-08-31T04:00:00Z');
    await runBackup(configured, now);

    const remaining = (await env.BACKUPS!.list({ prefix })).objects.map((o) => o.key);
    expect(remaining).toContain(`${prefix}2026-08-31T0400Z.sql`);
    expect(remaining).toContain(`${prefix}notes.txt`);
    // MIN_KEEP is 8 backups total — the fresh one counts, so 7 old ones survive
    const datedOld = remaining.filter((k) => /2026-04-\d\dT0400Z\.sql$/.test(k));
    expect(datedOld).toHaveLength(7);
    expect(datedOld).toContain(`${prefix}2026-04-06T0400Z.sql`);
    expect(datedOld).not.toContain(`${prefix}2026-04-05T0400Z.sql`);
  });
});
