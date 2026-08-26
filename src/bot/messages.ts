import type { Bot, Context } from 'grammy';
import { eq } from 'drizzle-orm';
import type { BotDeps } from './index';
import { upsertTelegramUser } from '../db/users';
import { scopedDb } from '../db/scoped';
import { inboxItems } from '../db/schema';
import { inboxItemKeyboard } from './keyboards';

const TITLE_MAX = 500;
const BODY_MAX = 10_000;

export function splitMessage(text: string): { title: string; body: string | null } {
  const trimmed = text.trim();
  const newline = trimmed.indexOf('\n');
  const firstLine = (newline === -1 ? trimmed : trimmed.slice(0, newline)).trim();
  const remainder = newline === -1 ? '' : trimmed.slice(newline + 1).trim();

  const title = firstLine.slice(0, TITLE_MAX);
  const overflow = firstLine.slice(TITLE_MAX);
  let body = [overflow, remainder].filter(Boolean).join('\n');
  if (body.length > BODY_MAX) body = `${body.slice(0, BODY_MAX)}…(truncated)`;
  return { title, body: body || null };
}

async function captureText(ctx: Context, deps: BotDeps, text: string): Promise<void> {
  if (!ctx.from || !ctx.chat) return;
  const { title, body } = splitMessage(text);
  if (!title) return; // whitespace-only: no DB write, no reply

  const user = await upsertTelegramUser(deps.db, ctx.from);
  const data = scopedDb(deps.db, user.id, deps.encryptionKey);
  const item = await data.inbox.create({ title, body, source: 'bot' });

  const sent = await ctx.reply('✅ Saved to Inbox', {
    reply_markup: inboxItemKeyboard(item.id, 'note', deps.appUrl),
  });
  // Remember the confirmation message so its keyboard can be edited later
  await deps.db
    .update(inboxItems)
    .set({ telegramMessageId: sent.message_id })
    .where(eq(inboxItems.id, item.id));
}

export function registerMessages(bot: Bot, deps: BotDeps): void {
  // Plain text (forwarded text arrives here too and is treated identically)
  bot.on('message:text', async (ctx) => {
    const text = ctx.message.text;
    if (text.startsWith('/')) {
      await ctx.reply('Unknown command — try /help. Any other text lands in your Inbox.');
      return;
    }
    await captureText(ctx, deps, text);
  });

  // Media with a caption: save the caption, note the attachment wasn't kept
  bot.on('message:caption', async (ctx) => {
    await captureText(ctx, deps, ctx.message.caption);
    await ctx.reply("ℹ️ I saved the caption — the attachment itself isn't stored (text only for now).");
  });

  // Everything else (media without caption, stickers, polls, locations, contacts):
  // polite decline, never silence
  bot.on('message', async (ctx) => {
    await ctx.reply('I can only handle text right now — send me a message and it lands in your Inbox.');
  });
}
