/**
 * Idempotent Telegram wiring for one environment. Run after each deploy:
 *
 *   TELEGRAM_BOT_TOKEN=... TELEGRAM_WEBHOOK_SECRET=... APP_URL=https://... \
 *     npx tsx scripts/setup-telegram.ts
 *
 * Sets the webhook (with secret token + allowed_updates), the persistent
 * chat menu button, and — per language — the command list and the two profile
 * descriptions. Then prints getWebhookInfo so failures are visible immediately.
 */
import { LOCALES, LOCALE_NAMES } from '../shared/i18n';
import { commandList } from '../src/bot/commands';
import { bt } from '../src/i18n/bot';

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

// Per language: commands + both profile texts. The default (no language_code)
// is English and covers every language we don't translate; `ru`/`uk` override
// it for those. Telegram trims short_description to 120 chars and description
// to 512 — keep the catalogue within that.
for (const locale of LOCALES) {
  const t = bt(locale);
  const language_code = locale === 'en' ? undefined : locale;
  const scope = language_code ? ` (${LOCALE_NAMES[locale]})` : '';

  await api('setMyCommands', { commands: commandList(locale), language_code });
  console.log(`  ↳ commands${scope}`);

  await api('setMyShortDescription', { short_description: t.botShortDescription, language_code });
  await api('setMyDescription', { description: t.botDescription, language_code });
  console.log(`  ↳ descriptions${scope}`);
}

const info = (await api('getWebhookInfo', {})) as Record<string, unknown>;
console.log('\ngetWebhookInfo:');
console.log(JSON.stringify(info, null, 2));
if (info.last_error_message) {
  console.error(`\n⚠️  last_error_message: ${info.last_error_message}`);
  process.exit(1);
}
