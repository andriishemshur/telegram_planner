import { Hono } from 'hono';

export type Env = {
  ASSETS: Fetcher;
  DB: D1Database;
};

const VERSION = '0.1.0';

const app = new Hono<{ Bindings: Env }>();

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

app.notFound((c) =>
  c.json({ error: { code: 'not_found', message: 'Not found' } }, 404),
);

app.onError((err, c) => {
  console.error(JSON.stringify({ level: 'error', message: err.message }));
  return c.json(
    { error: { code: 'internal', message: 'Something went wrong' } },
    500,
  );
});

export default {
  fetch: app.fetch,
} satisfies ExportedHandler<Env>;
