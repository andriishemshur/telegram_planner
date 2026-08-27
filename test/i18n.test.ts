import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test';
import worker from '../src/index';
import { clientFor } from './helpers';
import type { ApiUser } from '../shared/types';
import {
  localeFromLanguageCode,
  plural,
  resolveLocale,
} from '../shared/i18n';

describe('locale resolution', () => {
  it('maps Telegram language codes to our three locales', () => {
    expect(localeFromLanguageCode('ru')).toBe('ru');
    expect(localeFromLanguageCode('uk')).toBe('uk');
    expect(localeFromLanguageCode('en')).toBe('en');
    expect(localeFromLanguageCode('en-GB')).toBe('en');
    expect(localeFromLanguageCode('uk-UA')).toBe('uk');
    expect(localeFromLanguageCode('fr')).toBe('en'); // unsupported → English
    expect(localeFromLanguageCode(null)).toBe('en');
    // Belarusian / Kazakh speakers read Russian far more readily than English
    expect(localeFromLanguageCode('be')).toBe('ru');
    expect(localeFromLanguageCode('kk')).toBe('ru');
  });

  it('lets an explicit override beat the detected language', () => {
    expect(resolveLocale('uk', 'ru')).toBe('uk');
    expect(resolveLocale(null, 'ru')).toBe('ru');
    expect(resolveLocale('garbage', 'ru')).toBe('ru'); // invalid override ignored
    expect(resolveLocale(undefined, undefined)).toBe('en');
  });
});

describe('plural', () => {
  it('English: one vs other', () => {
    expect(plural('en', 1, { one: '# item', other: '# items' })).toBe('1 item');
    expect(plural('en', 5, { one: '# item', other: '# items' })).toBe('5 items');
  });

  it('Russian: one / few / many', () => {
    const forms = { one: '# пункт', few: '# пункта', many: '# пунктов', other: '# пунктов' };
    expect(plural('ru', 1, forms)).toBe('1 пункт');
    expect(plural('ru', 3, forms)).toBe('3 пункта');
    expect(plural('ru', 5, forms)).toBe('5 пунктов');
    expect(plural('ru', 21, forms)).toBe('21 пункт');
  });

  it('Ukrainian: one / few / many', () => {
    const forms = { one: '# пункт', few: '# пункти', many: '# пунктів', other: '# пунктів' };
    expect(plural('uk', 1, forms)).toBe('1 пункт');
    expect(plural('uk', 2, forms)).toBe('2 пункти');
    expect(plural('uk', 11, forms)).toBe('11 пунктів');
  });
});

describe('locale via the API', () => {
  const userOf = async (res: Response) => ((await res.json()) as { user: ApiUser }).user;

  it('defaults to auto (null override) and resolves from the Telegram language', async () => {
    const ru = await clientFor({ id: 3101, first_name: 'Ру', language_code: 'ru' });
    const me = await userOf(await ru.get('/api/me'));
    expect(me.locale).toBeNull();
    expect(me.resolvedLocale).toBe('ru');
  });

  it('stores an explicit override and reports it as resolved', async () => {
    const c = await clientFor({ id: 3102, first_name: 'Test', language_code: 'ru' });
    const saved = await userOf(await c.patch('/api/me', { locale: 'uk' }));
    expect(saved.locale).toBe('uk');
    expect(saved.resolvedLocale).toBe('uk');

    const cleared = await userOf(await c.patch('/api/me', { locale: null }));
    expect(cleared.locale).toBeNull();
    expect(cleared.resolvedLocale).toBe('ru'); // back to auto
  });

  it('rejects an unsupported locale', async () => {
    const c = await clientFor({ id: 3103, first_name: 'Test' });
    expect((await c.patch('/api/me', { locale: 'de' })).status).toBe(422);
  });

  it('keeps the override private to each user', async () => {
    const a = await clientFor({ id: 3104, first_name: 'A', language_code: 'en' });
    const b = await clientFor({ id: 3105, first_name: 'B', language_code: 'en' });
    await a.patch('/api/me', { locale: 'ru' });
    expect((await userOf(await b.get('/api/me'))).locale).toBeNull();
  });
});

describe('the bot speaks the user\'s language', () => {
  const realFetch = globalThis.fetch;
  const sent: Array<{ chat_id: number; text: string }> = [];

  beforeAll(() => {
    globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
      if (!url.startsWith('https://api.telegram.org/')) {
        return realFetch(input as Parameters<typeof realFetch>[0], init);
      }
      const method = new URL(url).pathname.split('/').pop()!;
      const payload = init?.body ? JSON.parse(String(init.body)) : {};
      if (method === 'sendMessage') sent.push(payload);
      const result =
        method === 'getMe'
          ? { id: 1, is_bot: true, first_name: 'TestBot', username: 'test_bot', can_join_groups: true, can_read_all_group_messages: false, supports_inline_queries: false }
          : method === 'sendMessage'
            ? { message_id: 1, date: 0, chat: { id: payload.chat_id, type: 'private' }, text: payload.text }
            : true;
      return new Response(JSON.stringify({ ok: true, result }), { headers: { 'Content-Type': 'application/json' } });
    }) as typeof fetch;
  });
  afterAll(() => {
    globalThis.fetch = realFetch;
  });
  beforeEach(() => {
    sent.length = 0;
  });

  async function sendStart(userId: number, language_code?: string) {
    const ctx = createExecutionContext();
    const update = {
      update_id: 50_000 + userId,
      message: {
        message_id: 1,
        date: Math.floor(Date.now() / 1000),
        chat: { id: userId, type: 'private', first_name: 'T' },
        from: { id: userId, is_bot: false, first_name: 'T', ...(language_code ? { language_code } : {}) },
        text: '/start',
        entities: [{ type: 'bot_command', offset: 0, length: 6 }],
      },
    };
    const res = await worker.fetch(
      new Request('http://planner.test/telegram/webhook', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Telegram-Bot-Api-Secret-Token': env.TELEGRAM_WEBHOOK_SECRET,
        },
        body: JSON.stringify(update),
      }),
      env,
      ctx,
    );
    await waitOnExecutionContext(ctx);
    return res;
  }

  it('replies in Russian to a ru user and Ukrainian to a uk user', async () => {
    await sendStart(3201, 'ru');
    expect(sent[0]!.text).toContain('Я твой планер');

    sent.length = 0;
    await sendStart(3202, 'uk');
    expect(sent[0]!.text).toContain('Я твій планер');

    sent.length = 0;
    await sendStart(3203, 'fr');
    expect(sent[0]!.text).toContain("I'm your planner");
  });

  it('honours a stored override over the Telegram language', async () => {
    const c = await clientFor({ id: 3204, first_name: 'T', language_code: 'ru' });
    await c.patch('/api/me', { locale: 'uk' });
    await sendStart(3204, 'ru');
    expect(sent[0]!.text).toContain('твій планер'); // Ukrainian, not Russian
  });
});
