import type { Bot } from 'grammy';
import type { BotDeps } from './index';
import { upsertTelegramUser } from '../db/users';
import { scopedDb } from '../db/scoped';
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
    const data = scopedDb(deps.db, user.id, deps.encryptionKey);
    const item = await data.inbox.get(id);
    // Foreign items are invisible to the scoped lookup, so this one message
    // covers both "deleted" and "not yours"
    if (!item) {
      await ctx.answerCallbackQuery({ text: 'This item no longer exists' });
      return;
    }

    if (action === 'del') {
      await data.inbox.softDelete(id);
      await ctx.editMessageText('🗑 Deleted');
      await ctx.answerCallbackQuery({ text: 'Deleted' });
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
        reply_markup: inboxItemKeyboard(id, parsedType.data, deps.appUrl),
      });
    }
    await ctx.answerCallbackQuery({ text: `Marked as ${parsedType.data}` });
  });
}
