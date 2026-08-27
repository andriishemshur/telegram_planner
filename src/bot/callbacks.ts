import type { Bot } from 'grammy';
import type { BotDeps } from './index';
import { upsertTelegramUser } from '../db/users';
import { scopedDb } from '../db/scoped';
import { resolveLocale } from '../../shared/i18n';
import { bt } from '../i18n/bot';
import { inboxItemKeyboard } from './keyboards';
import { inboxType } from '../../shared/schemas';

export function registerCallbacks(bot: Bot, deps: BotDeps): void {
  bot.on('callback_query:data', async (ctx) => {
    const parts = ctx.callbackQuery.data.split(':');
    if (parts.length !== 3 || parts[0] !== 'ib') {
      await ctx.answerCallbackQuery();
      return;
    }
    const [, action, id] = parts as [string, string, string];

    const user = await upsertTelegramUser(deps.db, ctx.from);
    const t = bt(resolveLocale(user.locale, user.languageCode));
    const data = scopedDb(deps.db, user.id, deps.encryptionKey);
    const item = await data.inbox.get(id);
    // Foreign items are invisible to the scoped lookup, so this one message
    // covers both "deleted" and "not yours"
    if (!item) {
      await ctx.answerCallbackQuery({ text: t.itemGone });
      return;
    }

    if (action === 'del') {
      await data.inbox.softDelete(id);
      await ctx.editMessageText(t.deletedMessage);
      await ctx.answerCallbackQuery({ text: t.deletedToast });
      return;
    }

    const parsedType = inboxType.safeParse(action);
    if (!parsedType.success) {
      await ctx.answerCallbackQuery();
      return;
    }
    if (item.type !== parsedType.data) {
      await data.inbox.update(id, { type: parsedType.data });
      await ctx.editMessageReplyMarkup({
        reply_markup: inboxItemKeyboard(t, id, parsedType.data, deps.appUrl),
      });
    }
    await ctx.answerCallbackQuery({ text: t.markedAs(parsedType.data) });
  });
}
