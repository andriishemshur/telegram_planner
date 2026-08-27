import type { Bot, Context } from 'grammy';
import { eq } from 'drizzle-orm';
import type { BotDeps } from './index';
import { upsertTelegramUser } from '../db/users';
import { scopedDb } from '../db/scoped';
import { inboxItems } from '../db/schema';
import { resolveLocale } from '../../shared/i18n';
import { bt, type BotStrings } from '../i18n/bot';
import { inboxItemKeyboard } from './keyboards';

const TITLE_MAX = 500;
const BODY_MAX = 10_000;

export function splitMessage(text: string, truncatedSuffix = '…(truncated)'): { title: string; body: string | null } {
  const trimmed = text.trim();
  const newline = trimmed.indexOf('\n');
  const firstLine = (newline === -1 ? trimmed : trimmed.slice(0, newline)).trim();
  const remainder = newline === -1 ? '' : trimmed.slice(newline + 1).trim();

  const title = firstLine.slice(0, TITLE_MAX);
  const overflow = firstLine.slice(TITLE_MAX);
  let body = [overflow, remainder].filter(Boolean).join('\n');
  if (body.length > BODY_MAX) body = `${body.slice(0, BODY_MAX)}${truncatedSuffix}`;
  return { title, body: body || null };
}

async function captureText(
  ctx: Context,
  deps: BotDeps,
  t: BotStrings,
  userId: string,
  text: string,
): Promise<void> {
  if (!ctx.chat) return;
  const { title, body } = splitMessage(text, t.truncated);
  if (!title) return; // whitespace-only: no DB write, no reply

  const data = scopedDb(deps.db, userId, deps.encryptionKey);
  const item = await data.inbox.create({ title, body, source: 'bot' });

  const sent = await ctx.reply(t.savedToInbox, {
    reply_markup: inboxItemKeyboard(t, item.id, 'note', deps.appUrl),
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
    if (!ctx.from) return;
    const user = await upsertTelegramUser(deps.db, ctx.from);
    const t = bt(resolveLocale(user.locale, user.languageCode));
    const text = ctx.message.text;
    if (text.startsWith('/')) {
      await ctx.reply(t.unknownCommand);
      return;
    }
    await captureText(ctx, deps, t, user.id, text);
  });

  // Media with a caption: save the caption, note the attachment wasn't kept
  bot.on('message:caption', async (ctx) => {
    if (!ctx.from) return;
    const user = await upsertTelegramUser(deps.db, ctx.from);
    const t = bt(resolveLocale(user.locale, user.languageCode));
    await captureText(ctx, deps, t, user.id, ctx.message.caption);
    await ctx.reply(t.captionSaved);
  });

  // Everything else (media without caption, stickers, polls, locations, contacts):
  // polite decline, never silence
  bot.on('message', async (ctx) => {
    const t = bt(resolveLocale(null, ctx.from?.language_code));
    await ctx.reply(t.onlyText);
  });
}
