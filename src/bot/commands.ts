import type { Bot } from 'grammy';
import type { BotDeps } from './index';
import { upsertTelegramUser } from '../db/users';
import { scopedDb } from '../db/scoped';
import { todayInTz } from '../lib/dates';
import { resolveLocale, type Locale } from '../../shared/i18n';
import { bt } from '../i18n/bot';
import { openPlannerKeyboard } from './keyboards';
import { formatTaskSections } from './digest';

/** Command list for BotFather's `setMyCommands`, per language. */
const COMMAND_DESCRIPTIONS: Record<Locale, Record<string, string>> = {
  en: {
    start: 'Start the planner',
    app: 'Open the planner app',
    inbox: 'What is in your inbox',
    today: 'Tasks due or overdue today',
    settings: 'Timezone and reminders',
    help: 'How this bot works',
  },
  ru: {
    start: 'Запустить планер',
    app: 'Открыть приложение планера',
    inbox: 'Что во входящих',
    today: 'Задачи на сегодня и просроченные',
    settings: 'Часовой пояс и напоминания',
    help: 'Как работает бот',
  },
  uk: {
    start: 'Запустити планер',
    app: 'Відкрити застосунок планера',
    inbox: 'Що у вхідних',
    today: 'Завдання на сьогодні та прострочені',
    settings: 'Часовий пояс і нагадування',
    help: 'Як працює бот',
  },
};

const COMMAND_ORDER = ['start', 'app', 'inbox', 'today', 'settings', 'help'] as const;

export function commandList(locale: Locale) {
  const d = COMMAND_DESCRIPTIONS[locale];
  return COMMAND_ORDER.map((command) => ({ command, description: d[command]! }));
}

export function registerCommands(bot: Bot, deps: BotDeps): void {
  bot.command('start', async (ctx) => {
    if (!ctx.from) return;
    const now = Date.now();
    const user = await upsertTelegramUser(deps.db, ctx.from);
    const t = bt(resolveLocale(user.locale, user.languageCode));
    const isNew = now - user.createdAt < 5_000;
    const name = ctx.from.first_name ?? '';
    await ctx.reply(isNew ? t.startNew(name) : t.startBack(name), {
      reply_markup: openPlannerKeyboard(t, deps.appUrl),
    });
  });

  bot.command('app', async (ctx) => {
    if (!ctx.from) return;
    const user = await upsertTelegramUser(deps.db, ctx.from);
    const t = bt(resolveLocale(user.locale, user.languageCode));
    await ctx.reply(t.appOpen, { reply_markup: openPlannerKeyboard(t, deps.appUrl) });
  });

  bot.command('inbox', async (ctx) => {
    if (!ctx.from) return;
    const user = await upsertTelegramUser(deps.db, ctx.from);
    const t = bt(resolveLocale(user.locale, user.languageCode));
    const data = scopedDb(deps.db, user.id, deps.encryptionKey);
    const counts = await data.counts(todayInTz(user.timezone));
    const recent = await data.inbox.list({ status: 'new', limit: 5 });
    const lines =
      recent.length === 0
        ? t.inboxEmpty
        : [t.inboxHeader(counts.inboxNew), ...recent.map((i) => t.taskPlain({ title: i.title, dueDate: null }))].join('\n');
    await ctx.reply(lines, { reply_markup: openPlannerKeyboard(t, deps.appUrl) });
  });

  bot.command('today', async (ctx) => {
    if (!ctx.from) return;
    const user = await upsertTelegramUser(deps.db, ctx.from);
    const t = bt(resolveLocale(user.locale, user.languageCode));
    const data = scopedDb(deps.db, user.id, deps.encryptionKey);
    const today = todayInTz(user.timezone);
    const [overdue, dueToday] = await Promise.all([
      data.tasks.list({ due: 'overdue', limit: 15, today }),
      data.tasks.list({ due: 'today', limit: 15, today }),
    ]);

    const body = formatTaskSections(t, overdue, dueToday, 15);
    await ctx.reply(body ?? t.nothingDueToday, { reply_markup: openPlannerKeyboard(t, deps.appUrl) });
  });

  bot.command('settings', async (ctx) => {
    if (!ctx.from) return;
    const user = await upsertTelegramUser(deps.db, ctx.from);
    const t = bt(resolveLocale(user.locale, user.languageCode));
    const reminders = user.remindersEnabled ? t.remindersAt(user.reminderHour) : t.remindersOff;
    await ctx.reply(t.settings({ timezone: user.timezone, reminders }), {
      reply_markup: openPlannerKeyboard(t, deps.appUrl),
    });
  });

  bot.command('help', async (ctx) => {
    const user = ctx.from ? await upsertTelegramUser(deps.db, ctx.from) : null;
    const t = bt(resolveLocale(user?.locale, user?.languageCode ?? ctx.from?.language_code));
    await ctx.reply(t.help);
  });
}
