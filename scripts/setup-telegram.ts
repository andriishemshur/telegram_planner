/**
 * Idempotent Telegram wiring for one environment. Run after each deploy:
 *
 *   TELEGRAM_BOT_TOKEN=... TELEGRAM_WEBHOOK_SECRET=... APP_URL=https://... \
 *     npx tsx scripts/setup-telegram.ts
 *
 * Sets the webhook (with secret token + allowed_updates), the persistent
 * chat menu button, and the command list — then prints getWebhookInfo so
 * failures are visible immediately.
 */
import { COMMAND_LIST } from '../src/bot/commands';

const token = process.env.TELEGRAM_BOT_TOKEN;
const secret = process.env.TELEGRAM_WEBHOOK_SECRET;
const appUrl = process.env.APP_URL;

if (!token || !secret || !appUrl) {
  console.error('Missing TELEGRAM_BOT_TOKEN, TELEGRAM_WEBHOOK_SECRET, or APP_URL');
  process.exit(1);
}

async function api(method: string, payload: Record<string, unknown>): Promise<unknown> {
  const res = await fetch(`https://api.telegram.org/bot${token}/${method}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(payload),
  });
  const body = (await res.json()) as { ok: boolean; description?: string; result?: unknown };
  if (!body.ok) throw new Error(`${method} failed: ${body.description}`);
  console.log(`✓ ${method}`);
  return body.result;
}

await api('setWebhook', {
  url: `${appUrl}/telegram/webhook`,
  secret_token: secret,
  allowed_updates: ['message', 'callback_query'],
});

await api('setChatMenuButton', {
  menu_button: { type: 'web_app', text: 'Open Planner', web_app: { url: appUrl } },
});

await api('setMyCommands', { commands: COMMAND_LIST });

const info = (await api('getWebhookInfo', {})) as Record<string, unknown>;
console.log('\ngetWebhookInfo:');
console.log(JSON.stringify(info, null, 2));
if (info.last_error_message) {
  console.error(`\n⚠️  last_error_message: ${info.last_error_message}`);
  process.exit(1);
}
