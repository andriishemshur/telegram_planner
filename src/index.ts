import { Hono } from 'hono';
import { authMiddleware, type AuthVars } from './auth/middleware';
import { meRoutes } from './api/me';
import { inboxRoutes } from './api/inbox';
import { taskRoutes } from './api/tasks';
import { projectRoutes } from './api/projects';

export type Env = {
  ASSETS: Fetcher;
  DB: D1Database;
  BOT_TOKEN?: string;
  TELEGRAM_WEBHOOK_SECRET?: string;
};

const VERSION = '0.2.0';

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

app.use('/api/*', authMiddleware);
app.route('/api/me', meRoutes);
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
} satisfies ExportedHandler<Env>;
