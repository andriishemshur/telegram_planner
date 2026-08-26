import { Bot } from 'grammy';
import type { UserFromGetMe } from 'grammy/types';
import type { Db } from '../db/client';
import { registerCommands } from './commands';
import { registerMessages } from './messages';
import { registerCallbacks } from './callbacks';

export type BotDeps = {
  db: Db;
  appUrl: string;
  encryptionKey: CryptoKey;
};

// One getMe per isolate; handlers close over per-request deps, so the Bot
// object itself is rebuilt per request (cheap, and concurrency-safe).
let cachedBotInfo: UserFromGetMe | undefined;

export async function makeBot(token: string, deps: BotDeps): Promise<Bot> {
  const bot = new Bot(token, { botInfo: cachedBotInfo });

  // Private-chat bot only: ignore groups/channels entirely
  bot.use(async (ctx, next) => {
    if (ctx.chat && ctx.chat.type !== 'private') return;
    await next();
  });

  registerCommands(bot, deps);
  registerCallbacks(bot, deps);
  registerMessages(bot, deps); // last: its bot.on('message') is the catch-all

  if (!cachedBotInfo) {
    await bot.init();
    cachedBotInfo = bot.botInfo;
  }
  return bot;
}
