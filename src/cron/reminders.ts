import { eq, lt } from 'drizzle-orm';
import { createDb } from '../db/client';
import { processedUpdates, users } from '../db/schema';
import { scopedDb, type TaskRow } from '../db/scoped';
import { importEncryptionKey } from '../lib/crypto';
import { todayInTz } from '../lib/dates';
import { resolveLocale } from '../../shared/i18n';
import { bt, type BotStrings } from '../i18n/bot';
import { formatTaskSections } from '../bot/digest';
import type { Env } from '../index';

function hourInTz(tz: string, now: Date): number {
  return Number(
    new Intl.DateTimeFormat('en-GB', { timeZone: tz, hour: 'numeric', hourCycle: 'h23' }).format(now),
  );
}

function digestText(t: BotStrings, overdue: TaskRow[], dueToday: TaskRow[]): string {
  const body = formatTaskSections(t, overdue, dueToday, 15);
  return body ? `${t.digestHeading}\n\n${body}` : t.digestHeading;
}

/**
 * Runs every 15 minutes. Prunes webhook dedup rows, then sends each user at
 * most one digest per local day, at their chosen hour. The last_digest_date
 * guard is written BEFORE sending — a cron that fires twice or retries can
 * never double-send (at-most-once, per spec).
 */
export async function runReminders(env: Env, now: Date = new Date()): Promise<void> {
  const db = createDb(env.DB);

  await db
    .delete(processedUpdates)
    .where(lt(processedUpdates.createdAt, now.getTime() - 24 * 60 * 60 * 1000));

  if (!env.BOT_TOKEN || !env.ENCRYPTION_KEY) return;
  const encryptionKey = await importEncryptionKey(env.ENCRYPTION_KEY);

  const candidates = await db.select().from(users).where(eq(users.remindersEnabled, true));

  for (const user of candidates) {
    try {
      const today = todayInTz(user.timezone, now);
      if (hourInTz(user.timezone, now) !== user.reminderHour) continue;
      if (user.lastDigestDate === today) continue;

      const data = scopedDb(db, user.id, encryptionKey);
      const [overdue, dueToday] = await Promise.all([
        data.tasks.list({ due: 'overdue', limit: 15, today }),
        data.tasks.list({ due: 'today', limit: 15, today }),
      ]);

      await db.update(users).set({ lastDigestDate: today }).where(eq(users.id, user.id));

      // A daily "you have 0 tasks" is how a user mutes a bot — send nothing
      if (overdue.length === 0 && dueToday.length === 0) continue;

      const t = bt(resolveLocale(user.locale, user.languageCode));
      const res = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/sendMessage`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          chat_id: user.telegramId,
          text: digestText(t, overdue, dueToday),
          reply_markup: env.APP_URL
            ? { inline_keyboard: [[{ text: t.openPlanner, web_app: { url: env.APP_URL } }]] }
            : undefined,
        }),
      });
      if (!res.ok) {
        console.error(
          JSON.stringify({ level: 'error', source: 'digest', userId: user.id, status: res.status }),
        );
      }
    } catch (err) {
      // One user's failure must not starve the rest
      console.error(
        JSON.stringify({
          level: 'error',
          source: 'digest',
          userId: user.id,
          message: err instanceof Error ? err.message : String(err),
        }),
      );
    }
  }
}
