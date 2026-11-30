import { Hono } from 'hono';
import { createDb } from './db/client';
import { processedUpdates } from './db/schema';
import { makeBot } from './bot/index';
import { runReminders } from './cron/reminders';
import { runBackup } from './cron/backup';
import { importEncryptionKey } from './lib/crypto';
import { resolveLocale } from '../shared/i18n';
import { bt } from './i18n/bot';
import { authMiddleware, type AuthVars } from './auth/middleware';
import { timingSafeEqual } from './auth/initData';
import { meRoutes } from './api/me';
import { homeRoutes } from './api/home';
import { inboxRoutes } from './api/inbox';
import { taskRoutes } from './api/tasks';
import { projectRoutes } from './api/projects';

export type Env = {
  ASSETS: Fetcher;
  DB: D1Database;
  BOT_TOKEN?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
  APP_URL?: string;
  /** Base64 AES-256 key. Encrypts task/inbox/project text at rest — see src/lib/crypto.ts. */
  ENCRYPTION_KEY?: string;
  /** Weekly off-site backup — see src/cron/backup.ts. All four are needed together. */
  BACKUPS?: R2Bucket;
  CF_API_TOKEN?: string;
  CF_ACCOUNT_ID?: string;
  D1_DATABASE_ID?: string;
  /** Telegram chat id to alert when a cron job fails. Optional. */
  OWNER_TELEGRAM_ID?: string;
};

/** Monday 04:00 UTC — the weekly backup slot, kept in sync with wrangler.jsonc. */
const BACKUP_CRON = '0 4 * * 1';

const VERSION = '1.0.0';

const app = new Hono<{ Bindings: Env; Variables: AuthVars }>();

app.get('/health', async (c) => {
  let dbOk = false;
  try {
    await c.env.DB.prepare('SELECT 1').first();
    dbOk = true;
  } catch (err) {
    console.error(JSON.stringify({ level: 'error', message: `health db check: ${String(err)}` }));
  }
  return c.json({ ok: true, version: VERSION, dbOk });
});

app.post('/telegram/webhook', async (c) => {
  const secret = c.req.header('X-Telegram-Bot-Api-Secret-Token');
  if (!c.env.TELEGRAM_WEBHOOK_SECRET || !timingSafeEqual(secret ?? '', c.env.TELEGRAM_WEBHOOK_SECRET)) {
    return c.json({ error: { code: 'forbidden', message: 'Bad secret token' } }, 401);
  }
  if (!c.env.BOT_TOKEN || !c.env.ENCRYPTION_KEY) {
    console.error(JSON.stringify({ level: 'error', message: 'BOT_TOKEN or ENCRYPTION_KEY not configured' }));
    return c.json({ ok: true });
  }

  let update: { update_id?: number };
  try {
    update = await c.req.json();
  } catch {
    return c.json({ ok: true });
  }
  if (typeof update.update_id !== 'number') return c.json({ ok: true });

  const db = createDb(c.env.DB);

  // Telegram redelivers updates that don't get a prompt 200 — check-and-insert
  // makes redelivery a no-op instead of a duplicate inbox item
  const inserted = await db
    .insert(processedUpdates)
    .values({ updateId: update.update_id, createdAt: Date.now() })
    .onConflictDoNothing()
    .returning({ id: processedUpdates.updateId });
  if (inserted.length === 0) return c.json({ ok: true });

  try {
    const appUrl = new URL(c.req.url).origin;
    const encryptionKey = await importEncryptionKey(c.env.ENCRYPTION_KEY);
    const bot = await makeBot(c.env.BOT_TOKEN, { db, appUrl, encryptionKey });
    await bot.handleUpdate(update as Parameters<typeof bot.handleUpdate>[0]);
  } catch (err) {
    // Never propagate into a Telegram retry loop
    console.error(
      JSON.stringify({
        level: 'error',
        source: 'telegram_webhook',
        message: err instanceof Error ? err.message : String(err),
      }),
    );
    // Generic apology instead of silence, best-effort
    const msg = (update as { message?: { chat?: { id?: number }; from?: { language_code?: string } } }).message;
    const chatId = msg?.chat?.id;
    if (chatId) {
      try {
        const t = bt(resolveLocale(null, msg?.from?.language_code));
        await fetch(`https://api.telegram.org/bot${c.env.BOT_TOKEN}/sendMessage`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ chat_id: chatId, text: t.somethingWrong }),
        });
      } catch {
        // give up quietly; the 200 below stops redelivery either way
      }
    }
  }
  return c.json({ ok: true });
});

app.use('/api/*', authMiddleware);
app.route('/api/me', meRoutes);
app.route('/api/home', homeRoutes);
app.route('/api/inbox', inboxRoutes);
app.route('/api/tasks', taskRoutes);
app.route('/api/projects', projectRoutes);

app.notFound((c) =>
  c.json({ error: { code: 'not_found', message: 'Not found' } }, 404),
);

app.onError((err, c) => {
  console.error(
    JSON.stringify({
      level: 'error',
      path: c.req.path,
      message: err.message,
      stack: err.stack,
    }),
  );
  return c.json(
    { error: { code: 'internal', message: 'Something went wrong' } },
    500,
  );
});

export default {
  fetch: app.fetch,
  scheduled(controller, env, ctx) {
    ctx.waitUntil(controller.cron === BACKUP_CRON ? runBackup(env) : runReminders(env));
  },
} satisfies ExportedHandler<Env>;
