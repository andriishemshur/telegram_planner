import { createMiddleware } from 'hono/factory';
import { verifyInitData } from './initData';
import { createDb } from '../db/client';
import { upsertTelegramUser } from '../db/users';
import { scopedDb, type ScopedDb, type UserRow } from '../db/scoped';
import { apiError } from '../lib/errors';
import { rateLimitExceeded } from '../lib/ratelimit';
import type { Env } from '../index';

export type AuthVars = {
  user: UserRow;
  data: ScopedDb;
};

export const authMiddleware = createMiddleware<{
  Bindings: Env;
  Variables: AuthVars;
}>(async (c, next) => {
  const header = c.req.header('Authorization') ?? '';
  if (!header.startsWith('tma ')) {
    return apiError(c, 401, 'invalid_init_data', 'Missing initData');
  }
  if (!c.env.BOT_TOKEN) {
    console.error(JSON.stringify({ level: 'error', message: 'BOT_TOKEN not configured' }));
    return apiError(c, 500, 'internal', 'Server misconfigured');
  }

  const verified = await verifyInitData(header.slice(4), c.env.BOT_TOKEN);
  if (!verified) {
    return apiError(c, 401, 'invalid_init_data', 'initData failed verification');
  }

  if (rateLimitExceeded(String(verified.user.id))) {
    return apiError(c, 429, 'rate_limited', 'Too many requests');
  }

  const db = createDb(c.env.DB);
  const user = await upsertTelegramUser(db, verified.user);
  c.set('user', user);
  c.set('data', scopedDb(db, user.id));
  await next();
});
