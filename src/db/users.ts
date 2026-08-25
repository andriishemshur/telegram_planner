import type { Db } from './client';
import { users } from './schema';
import type { UserRow } from './scoped';
import { newId } from '../lib/ids';
import type { InitDataUser } from '../auth/initData';

/** Upsert by telegram_id: create on first contact, refresh mutable fields after. */
export async function upsertTelegramUser(
  db: Db,
  tg: InitDataUser,
): Promise<UserRow> {
  const telegramId = String(tg.id);
  const now = Date.now();
  const fresh = {
    username: tg.username ?? null,
    firstName: tg.first_name ?? null,
    lastName: tg.last_name ?? null,
    languageCode: tg.language_code ?? null,
    updatedAt: now,
    lastSeenAt: now,
  };

  // Single atomic statement — concurrent first requests must not race the
  // unique telegram_id constraint into a 500.
  const [row] = await db
    .insert(users)
    .values({ id: newId(), telegramId, createdAt: now, ...fresh })
    .onConflictDoUpdate({ target: users.telegramId, set: fresh })
    .returning();
  return row!;
}
