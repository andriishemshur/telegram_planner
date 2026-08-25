import { createExecutionContext, env, waitOnExecutionContext } from 'cloudflare:test';
import worker from '../src/index';

const encoder = new TextEncoder();

async function hmac(key: Uint8Array, data: string): Promise<Uint8Array> {
  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    key as BufferSource,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );
  return new Uint8Array(await crypto.subtle.sign('HMAC', cryptoKey, encoder.encode(data)));
}

function hex(bytes: Uint8Array): string {
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
}

export type TgUser = {
  id: number;
  first_name?: string;
  username?: string;
  language_code?: string;
};

/** Builds a signed initData string the way Telegram would. */
export async function makeInitData(
  user: TgUser,
  opts: { botToken?: string; authDate?: number } = {},
): Promise<string> {
  const botToken = opts.botToken ?? env.BOT_TOKEN;
  const authDate = opts.authDate ?? Math.floor(Date.now() / 1000);
  const params = new URLSearchParams();
  params.set('user', JSON.stringify(user));
  params.set('auth_date', String(authDate));
  params.set('query_id', 'AAtest');

  const pairs = [...params.entries()].map(([k, v]) => `${k}=${v}`).sort();
  const secret = await hmac(encoder.encode('WebAppData'), botToken);
  const hash = hex(await hmac(secret, pairs.join('\n')));
  params.set('hash', hash);
  return params.toString();
}

export async function apiFetch(
  initData: string | null,
  path: string,
  init: { method?: string; body?: unknown } = {},
): Promise<Response> {
  const ctx = createExecutionContext();
  const headers: Record<string, string> = {};
  if (initData !== null) headers['Authorization'] = `tma ${initData}`;
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  const request = new Request(`http://planner.test${path}`, {
    method: init.method ?? 'GET',
    headers,
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const response = await worker.fetch(request, env, ctx);
  await waitOnExecutionContext(ctx);
  return response;
}

/** Convenience: a client bound to one signed user. */
export async function clientFor(user: TgUser) {
  const initData = await makeInitData(user);
  return {
    initData,
    get: (path: string) => apiFetch(initData, path),
    post: (path: string, body: unknown) => apiFetch(initData, path, { method: 'POST', body }),
    patch: (path: string, body: unknown) => apiFetch(initData, path, { method: 'PATCH', body }),
    del: (path: string) => apiFetch(initData, path, { method: 'DELETE' }),
  };
}

export type ApiClient = Awaited<ReturnType<typeof clientFor>>;
