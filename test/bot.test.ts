import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test';
import worker from '../src/index';
import { splitMessage } from '../src/bot/messages';
import { decryptField, importEncryptionKey } from '../src/lib/crypto';

// ---- Telegram API stub -----------------------------------------------------
// The worker and tests share one isolate, so patching globalThis.fetch
// intercepts grammY's outbound Bot API calls. D1 uses bindings, not fetch.

type ApiCall = { method: string; payload: Record<string, unknown> };
const apiCalls: ApiCall[] = [];
const realFetch = globalThis.fetch;

beforeAll(() => {
  globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url =
      typeof input === 'string' ? input : input instanceof URL ? input.toString() : input.url;
    if (!url.startsWith('https://api.telegram.org/')) {
      return realFetch(input as Parameters<typeof realFetch>[0], init);
    }
    const method = new URL(url).pathname.split('/').pop()!;
    let payload: Record<string, unknown> = {};
    const body = init?.body ?? (input instanceof Request ? await input.text() : undefined);
    if (typeof body === 'string' && body) payload = JSON.parse(body);
    apiCalls.push({ method, payload });
    const result =
      method === 'getMe'
        ? { id: 1, is_bot: true, first_name: 'TestBot', username: 'test_bot',
            can_join_groups: true, can_read_all_group_messages: false, supports_inline_queries: false }
        : method === 'sendMessage'
          ? { message_id: 777, date: 0, chat: { id: payload.chat_id, type: 'private' }, text: payload.text }
          : true;
    return new Response(JSON.stringify({ ok: true, result }), {
      headers: { 'Content-Type': 'application/json' },
    });
  }) as typeof fetch;
});

afterAll(() => {
  globalThis.fetch = realFetch;
});

beforeEach(() => {
  apiCalls.length = 0;
});

function calls(method: string): ApiCall[] {
  return apiCalls.filter((c) => c.method === method);
}

// ---- webhook helpers -------------------------------------------------------

let updateId = 1000;

function textUpdate(text: string, opts: { chatType?: string; userId?: number } = {}) {
  const userId = opts.userId ?? 555;
  // Telegram tags commands with a bot_command entity; grammY matches on it
  const command = /^\/\w+/.exec(text);
  return {
    update_id: updateId++,
    message: {
      message_id: 1,
      date: Math.floor(Date.now() / 1000),
      chat: { id: userId, type: opts.chatType ?? 'private', first_name: 'Test' },
      from: { id: userId, is_bot: false, first_name: 'Test' },
      text,
      ...(command
        ? { entities: [{ type: 'bot_command', offset: 0, length: command[0].length }] }
        : {}),
    },
  };
}

async function postWebhook(update: unknown, secret: string | null = env.TELEGRAM_WEBHOOK_SECRET) {
  const ctx = createExecutionContext();
  const headers: Record<string, string> = { 'Content-Type': 'application/json' };
  if (secret !== null) headers['X-Telegram-Bot-Api-Secret-Token'] = secret;
  const res = await worker.fetch(
    new Request('http://planner.test/telegram/webhook', {
      method: 'POST',
      headers,
      body: JSON.stringify(update),
    }),
    env,
    ctx,
  );
  await waitOnExecutionContext(ctx);
  return res;
}

/** Rows as the app would return them — decrypted, matching what the bot/API actually see. */
async function inboxRows(userId: number): Promise<Array<Record<string, unknown>>> {
  const { results } = await env.DB.prepare(
    `select i.* from inbox_items i join users u on u.id = i.user_id
     where u.telegram_id = ?1 and i.deleted_at is null order by i.id`,
  ).bind(String(userId)).all();
  const key = await importEncryptionKey(env.ENCRYPTION_KEY);
  return Promise.all(
    results.map(async (r) => ({
      ...r,
      title: await decryptField(key, r.title as string),
      body: await decryptField(key, r.body as string | null),
    })),
  );
}

/** Raw storage, undecrypted — for proving content is actually encrypted at rest. */
async function rawInboxRows(userId: number): Promise<Array<Record<string, unknown>>> {
  const { results } = await env.DB.prepare(
    `select i.* from inbox_items i join users u on u.id = i.user_id
     where u.telegram_id = ?1 and i.deleted_at is null order by i.id`,
  ).bind(String(userId)).all();
  return results;
}

// ---- tests -----------------------------------------------------------------

describe('webhook security and dedup', () => {
  it('rejects a missing or wrong secret token', async () => {
    expect((await postWebhook(textUpdate('x', { userId: 501 }), null)).status).toBe(401);
    expect((await postWebhook(textUpdate('x', { userId: 501 }), 'wrong')).status).toBe(401);
    expect(await inboxRows(501)).toHaveLength(0);
  });

  it('processes each update_id exactly once', async () => {
    const update = textUpdate('buy milk', { userId: 502 });
    expect((await postWebhook(update)).status).toBe(200);
    expect((await postWebhook(update)).status).toBe(200);
    const rows = await inboxRows(502);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.title).toBe('buy milk');
  });
});

describe('plain text capture', () => {
  it('saves text, replies with the type keyboard, stores the reply message id', async () => {
    await postWebhook(textUpdate('call the dentist', { userId: 503 }));
    const rows = await inboxRows(503);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.title).toBe('call the dentist');
    expect(rows[0]!.type).toBe('note');
    expect(rows[0]!.source).toBe('bot');
    expect(rows[0]!.telegram_message_id).toBe(777);

    const [reply] = calls('sendMessage');
    expect(reply!.payload.text).toContain('Saved to Inbox');
    const markup = reply!.payload.reply_markup as { inline_keyboard: Array<Array<{ text: string; callback_data?: string }>> };
    expect(markup.inline_keyboard[0]!.map((b) => b.text)).toEqual(['📝 Note ✓', '💡 Idea', '✅ Task']);
    expect(markup.inline_keyboard[0]![1]!.callback_data).toBe(`ib:idea:${rows[0]!.id}`);
  });

  it('splits multi-line messages into title and body', async () => {
    await postWebhook(textUpdate('Title line\nsecond line\nthird line', { userId: 504 }));
    const rows = await inboxRows(504);
    expect(rows[0]!.title).toBe('Title line');
    expect(rows[0]!.body).toBe('second line\nthird line');
  });

  it('ignores whitespace-only messages entirely', async () => {
    await postWebhook(textUpdate('   \n  \n ', { userId: 505 }));
    expect(await inboxRows(505)).toHaveLength(0);
    expect(calls('sendMessage')).toHaveLength(0);
  });

  it('ignores group chat messages entirely', async () => {
    await postWebhook(textUpdate('group noise', { chatType: 'group', userId: 506 }));
    expect(await inboxRows(506)).toHaveLength(0);
    expect(calls('sendMessage')).toHaveLength(0);
  });

  it('answers unknown slash commands instead of capturing them', async () => {
    await postWebhook(textUpdate('/frobnicate', { userId: 507 }));
    expect(await inboxRows(507)).toHaveLength(0);
    expect(calls('sendMessage')[0]!.payload.text).toContain('/help');
  });

  it('stores content encrypted at rest, not as plaintext', async () => {
    await postWebhook(textUpdate('a genuinely private thought', { userId: 520 }));
    const raw = await rawInboxRows(520);
    expect(raw).toHaveLength(1);
    // The row on disk must never equal what was typed...
    expect(raw[0]!.title).not.toBe('a genuinely private thought');
    expect(String(raw[0]!.title)).toMatch(/^v1:/);
    // ...while the app's own read path still recovers it correctly.
    const decrypted = await inboxRows(520);
    expect(decrypted[0]!.title).toBe('a genuinely private thought');
  });
});

describe('splitMessage truncation', () => {
  it('caps the title at 500 chars, moving the overflow into the body', () => {
    const { title, body } = splitMessage('x'.repeat(600));
    expect(title).toHaveLength(500);
    expect(body).toBe('x'.repeat(100));
  });

  it('truncates the body at 10000 with a marker', () => {
    const { body } = splitMessage(`t\n${'y'.repeat(12_000)}`);
    expect(body!.length).toBe(10_000 + '…(truncated)'.length);
    expect(body!.endsWith('…(truncated)')).toBe(true);
  });
});

describe('non-text messages', () => {
  it('saves the caption of a photo, noting the attachment was not kept', async () => {
    await postWebhook({
      update_id: updateId++,
      message: {
        message_id: 2, date: 1,
        chat: { id: 508, type: 'private' },
        from: { id: 508, is_bot: false, first_name: 'Test' },
        photo: [{ file_id: 'p1', file_unique_id: 'u1', width: 1, height: 1 }],
        caption: 'photo caption here',
      },
    });
    const rows = await inboxRows(508);
    expect(rows).toHaveLength(1);
    expect(rows[0]!.title).toBe('photo caption here');
    const texts = calls('sendMessage').map((m) => String(m.payload.text));
    expect(texts.some((t) => t.includes('Saved to Inbox'))).toBe(true);
    expect(texts.some((t) => t.includes("attachment itself isn't stored"))).toBe(true);
  });

  it('politely declines a sticker instead of silence', async () => {
    await postWebhook({
      update_id: updateId++,
      message: {
        message_id: 3, date: 1,
        chat: { id: 509, type: 'private' },
        from: { id: 509, is_bot: false, first_name: 'Test' },
        sticker: { file_id: 's1', file_unique_id: 'u2', type: 'regular', width: 1, height: 1, is_animated: false, is_video: false },
      },
    });
    expect(await inboxRows(509)).toHaveLength(0);
    expect(calls('sendMessage')[0]!.payload.text).toContain('only handle text');
  });
});

describe('commands', () => {
  it('/start greets with the web_app button and a first-time hint', async () => {
    await postWebhook(textUpdate('/start', { userId: 610 }));
    const [reply] = calls('sendMessage');
    expect(String(reply!.payload.text)).toContain('Inbox');
    const markup = reply!.payload.reply_markup as { inline_keyboard: Array<Array<{ text: string; web_app?: { url: string } }>> };
    expect(markup.inline_keyboard[0]![0]!.web_app?.url).toBe('http://planner.test');
  });

  it('/inbox lists recent new items with the count', async () => {
    await postWebhook(textUpdate('first thing', { userId: 620 }));
    await postWebhook(textUpdate('second thing', { userId: 620 }));
    apiCalls.length = 0;
    await postWebhook(textUpdate('/inbox', { userId: 620 }));
    const text = String(calls('sendMessage')[0]!.payload.text);
    expect(text).toContain('2 new items');
    expect(text).toContain('first thing');
    expect(text).toContain('second thing');
  });

  it('/today shows nothing-due copy when empty', async () => {
    await postWebhook(textUpdate('/today', { userId: 630 }));
    expect(String(calls('sendMessage')[0]!.payload.text)).toContain('Nothing due today');
  });
});

describe('inline keyboard callbacks', () => {
  async function capture(userId: number): Promise<string> {
    await postWebhook(textUpdate('callback target', { userId }));
    const rows = await inboxRows(userId);
    return String(rows[rows.length - 1]!.id);
  }

  function callbackUpdate(data: string, userId: number) {
    return {
      update_id: updateId++,
      callback_query: {
        id: `cb${updateId}`,
        from: { id: userId, is_bot: false, first_name: 'Test' },
        message: {
          message_id: 777, date: 1,
          chat: { id: userId, type: 'private' },
        },
        chat_instance: 'ci',
        data,
      },
    };
  }

  it('changes the type, moves the ✓, and answers the query', async () => {
    const id = await capture(640);
    apiCalls.length = 0;
    await postWebhook(callbackUpdate(`ib:idea:${id}`, 640));

    const row = (await inboxRows(640)).find((r) => r.id === id)!;
    expect(row.type).toBe('idea');

    const [edit] = calls('editMessageReplyMarkup');
    const markup = edit!.payload.reply_markup as { inline_keyboard: Array<Array<{ text: string }>> };
    expect(markup.inline_keyboard[0]!.map((b) => b.text)).toEqual(['📝 Note', '💡 Idea ✓', '✅ Task']);
    expect(calls('answerCallbackQuery')).toHaveLength(1);
  });

  it('deletes the item and edits the message to show it', async () => {
    const id = await capture(650);
    apiCalls.length = 0;
    await postWebhook(callbackUpdate(`ib:del:${id}`, 650));

    expect((await inboxRows(650)).find((r) => r.id === id)).toBeUndefined();
    expect(String(calls('editMessageText')[0]!.payload.text)).toContain('Deleted');
  });

  it('answers "no longer exists" for foreign or deleted items', async () => {
    const id = await capture(660);
    // another user taps a button on user 660's item
    await postWebhook(callbackUpdate(`ib:idea:${id}`, 661));
    const answer = calls('answerCallbackQuery').pop()!;
    expect(String(answer.payload.text)).toContain('no longer exists');
    const row = (await inboxRows(660)).find((r) => r.id === id)!;
    expect(row.type).toBe('note');
  });
});
