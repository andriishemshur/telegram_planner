import { Hono } from 'hono';
import { eq } from 'drizzle-orm';
import { patchMeSchema } from '../../shared/schemas';
import { createDb } from '../db/client';
import { users } from '../db/schema';
import { todayInTz } from '../lib/dates';
import { userToApi } from '../lib/serialize';
import { parseBody } from './helpers';
import type { AuthVars } from '../auth/middleware';
import type { Env } from '../index';

export const meRoutes = new Hono<{ Bindings: Env; Variables: AuthVars }>();

meRoutes.get('/', async (c) => {
  const user = c.get('user');
  const counts = await c.get('data').counts(todayInTz(user.timezone));
  return c.json({ user: userToApi(user), counts });
});

meRoutes.patch('/', async (c) => {
  const parsed = await parseBody(c, patchMeSchema);
  if (!parsed.ok) return parsed.response;
  const user = c.get('user');
  const { homeLayout, ...rest } = parsed.value;
  // The column is TEXT; an explicit null clears it back to the default layout.
  const layoutPatch =
    homeLayout === undefined
      ? {}
      : { homeLayout: homeLayout === null ? null : JSON.stringify(homeLayout) };

  // users is keyed by the authenticated user's own id — the one table scopedDb
  // doesn't wrap, because it *is* the tenancy root.
  const [row] = await createDb(c.env.DB)
    .update(users)
    .set({ ...rest, ...layoutPatch, updatedAt: Date.now() })
    .where(eq(users.id, user.id))
    .returning();
  return c.json({ user: userToApi(row!) });
});
