import { eq } from 'drizzle-orm';
import type { Db } from './client';
import { users } from './schema';
import type { UserRow } from './scoped';
import { newId } from '../lib/ids';
import type { InitDataUser } from '../auth/initData';

/** How stale `last_seen_at` may get before a request bothers to refresh it. */
const LAST_SEEN_REFRESH_MS = 60 * 60 * 1000;

function profileChanged(row: UserRow, tg: InitDataUser): boolean {
  return (
    row.username !== (tg.username ?? null) ||
    row.firstName !== (tg.first_name ?? null) ||
    row.lastName !== (tg.last_name ?? null) ||
    row.languageCode !== (tg.language_code ?? null)
  );
}

/**
 * Resolve the authenticated Telegram user, creating them on first contact.
 *
 * This runs on *every* API request and bot update, so the common case — a known
 * user whose profile hasn't changed — is a single read with no write. We only
 * write when the profile actually differs or `last_seen_at` has gone stale,
 * which keeps a read-shaped request read-shaped.
 */
export async function upsertTelegramUser(
  db: Db,
  tg: InitDataUser,
  now: number = Date.now(),
): Promise<UserRow> {
  const telegramId = String(tg.id);

  const [existing] = await db
    .select()
    .from(users)
    .where(eq(users.telegramId, telegramId));

  if (existing) {
    const stale = now - (existing.lastSeenAt ?? 0) > LAST_SEEN_REFRESH_MS;
    if (!profileChanged(existing, tg) && !stale) return existing;

    const [updated] = await db
      .update(users)
      .set({
        username: tg.username ?? null,
        firstName: tg.first_name ?? null,
        lastName: tg.last_name ?? null,
        languageCode: tg.language_code ?? null,
        updatedAt: now,
        lastSeenAt: now,
      })
      .where(eq(users.id, existing.id))
      .returning();
    return updated!;
  }

  // First contact. Single atomic statement — concurrent first requests must not
  // race the unique telegram_id constraint into a 500.
  const fresh = {
    username: tg.username ?? null,
    firstName: tg.first_name ?? null,
    lastName: tg.last_name ?? null,
    languageCode: tg.language_code ?? null,
    updatedAt: now,
    lastSeenAt: now,
  };
  const [row] = await db
    .insert(users)
    .values({ id: newId(), telegramId, createdAt: now, ...fresh })
    .onConflictDoUpdate({ target: users.telegramId, set: fresh })
    .returning();
  return row!;
}
