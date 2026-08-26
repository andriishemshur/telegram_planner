import type { Bot } from 'grammy';
import type { BotDeps } from './index';
import { upsertTelegramUser } from '../db/users';
import { scopedDb } from '../db/scoped';
import { todayInTz } from '../lib/dates';
import { openPlannerKeyboard } from './keyboards';

export const COMMAND_LIST = [
  { command: 'start', description: 'Start the planner' },
  { command: 'app', description: 'Open the planner app' },
  { command: 'inbox', description: 'What is in your inbox' },
  { command: 'today', description: 'Tasks due or overdue today' },
  { command: 'settings', description: 'Timezone and reminders' },
  { command: 'help', description: 'How this bot works' },
] as const;

export function registerCommands(bot: Bot, deps: BotDeps): void {
  bot.command('start', async (ctx) => {
    if (!ctx.from) return;
    const now = Date.now();
    const user = await upsertTelegramUser(deps.db, ctx.from);
    const isNew = now - user.createdAt < 5_000;
    const hint = isNew
      ? '\n\nJust send me any message and it lands in your Inbox — organise it later in the app.'
      : '';
    await ctx.reply(`👋 Hi${ctx.from.first_name ? ` ${ctx.from.first_name}` : ''}! This is your planner.${hint}`, {
      reply_markup: openPlannerKeyboard(deps.appUrl),
    });
  });

  bot.command('app', async (ctx) => {
    if (!ctx.from) return;
    await upsertTelegramUser(deps.db, ctx.from);
    await ctx.reply('Open your planner:', { reply_markup: openPlannerKeyboard(deps.appUrl) });
  });

  bot.command('inbox', async (ctx) => {
    if (!ctx.from) return;
    const user = await upsertTelegramUser(deps.db, ctx.from);
    const data = scopedDb(deps.db, user.id, deps.encryptionKey);
    const counts = await data.counts(todayInTz(user.timezone));
    const recent = await data.inbox.list({ status: 'new', limit: 5 });
    const lines =
      recent.length === 0
        ? 'Nothing in your inbox — send me a message to capture something.'
        : [
            `📥 ${counts.inboxNew} new item${counts.inboxNew === 1 ? '' : 's'}:`,
            ...recent.map((i) => `• ${i.title}`),
          ].join('\n');
    await ctx.reply(lines, { reply_markup: openPlannerKeyboard(deps.appUrl) });
  });

  bot.command('today', async (ctx) => {
    if (!ctx.from) return;
    const user = await upsertTelegramUser(deps.db, ctx.from);
    const data = scopedDb(deps.db, user.id, deps.encryptionKey);
    const today = todayInTz(user.timezone);
    const [overdue, dueToday] = await Promise.all([
      data.tasks.list({ due: 'overdue', limit: 15, today }),
      data.tasks.list({ due: 'today', limit: 15, today }),
    ]);

    const sections: string[] = [];
    if (overdue.length > 0) {
      sections.push(`🔴 Overdue:\n${overdue.slice(0, 15).map((t) => `• ${t.title} (${t.dueDate})`).join('\n')}`);
    }
    const remaining = 15 - Math.min(overdue.length, 15);
    if (dueToday.length > 0 && remaining > 0) {
      sections.push(`📅 Due today:\n${dueToday.slice(0, remaining).map((t) => `• ${t.title}`).join('\n')}`);
    }
    const text = sections.length > 0 ? sections.join('\n\n') : '✨ Nothing due today — enjoy it.';
    await ctx.reply(text, { reply_markup: openPlannerKeyboard(deps.appUrl) });
  });

  bot.command('settings', async (ctx) => {
    if (!ctx.from) return;
    const user = await upsertTelegramUser(deps.db, ctx.from);
    const reminders = user.remindersEnabled
      ? `daily digest at ${String(user.reminderHour).padStart(2, '0')}:00`
      : 'reminders off';
    await ctx.reply(
      `🌍 Timezone: ${user.timezone}\n⏰ Reminders: ${reminders}\n\nChange these in the Mini App settings.`,
      { reply_markup: openPlannerKeyboard(deps.appUrl) },
    );
  });

  bot.command('help', async (ctx) => {
    await ctx.reply(
      [
        'Send me any text and it lands in your Inbox.',
        '',
        '/app — open the planner',
        '/inbox — new inbox items',
        '/today — due and overdue tasks',
        '/settings — timezone and reminders',
      ].join('\n'),
    );
  });
}
