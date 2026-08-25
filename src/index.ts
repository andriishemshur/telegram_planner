import { Hono } from 'hono';

export type Env = {
  ASSETS: Fetcher;
};

const VERSION = '0.1.0';

const app = new Hono<{ Bindings: Env }>();

app.get('/health', (c) => {
  // dbOk becomes a real D1 check in M1; until then the field is absent.
  return c.json({ ok: true, version: VERSION });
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
