/**
 * Bot-side message catalogue: English, Russian, Ukrainian.
 *
 * The `BotStrings` type is the contract — every locale must implement every
 * key, so a missing translation is a compile error, not a silent English
 * fallback at runtime. Pick a locale with `bt(locale)`; resolve the locale
 * itself with `resolveLocale(user.locale, user.languageCode)` from shared/i18n.
 *
 * Telegram messages here are plain text (no parse_mode), so `&`, `<`, `>` need
 * no escaping.
 */
import { plural, type Locale } from '../../shared/i18n';
import type { InboxType } from '../../shared/types';

type TaskLine = { title: string; dueDate: string | null };

export type BotStrings = {
  openPlanner: string;

  startNew: (name: string) => string;
  startBack: (name: string) => string;
  appOpen: string;

  inboxEmpty: string;
  inboxHeader: (n: number) => string;

  overdueHeading: string;
  dueTodayHeading: string;
  nothingDueToday: string;
  taskWithDate: (t: TaskLine) => string;
  taskPlain: (t: TaskLine) => string;

  settings: (opts: { timezone: string; reminders: string }) => string;
  remindersAt: (hour: number) => string;
  remindersOff: string;

  help: string;

  unknownCommand: string;
  savedToInbox: string;
  captionSaved: string;
  onlyText: string;
  truncated: string;

  itemGone: string;
  deletedMessage: string;
  deletedToast: string;
  markedAs: (type: InboxType) => string;

  typeNote: string;
  typeIdea: string;
  typeTask: string;
  delete: string;

  digestHeading: string;

  somethingWrong: string;

  /** BotFather profile texts (see scripts/setup-telegram.ts). */
  botShortDescription: string;
  botDescription: string;
};

const twoDigit = (n: number) => String(n).padStart(2, '0');

const en: BotStrings = {
  openPlanner: '📋 Open Planner',

  startNew: (name) =>
    `👋 Hi${name ? ` ${name}` : ''}! I'm your planner.\n\n` +
    'Send me any message — a thought, a task, a link — and it lands in your Inbox. ' +
    'Open the app (📋 button below) to turn inbox items into tasks and projects, ' +
    'and I\'ll send you one short summary of your day each morning.',
  startBack: (name) => `👋 Hi${name ? ` ${name}` : ''}! This is your planner.`,
  appOpen: 'Open your planner:',

  inboxEmpty: 'Nothing in your inbox — send me a message to capture something.',
  inboxHeader: (n) => `📥 ${plural('en', n, { one: '# new item', other: '# new items' })}:`,

  overdueHeading: '🔴 Overdue:',
  dueTodayHeading: '📅 Due today:',
  nothingDueToday: '✨ Nothing due today — enjoy it.',
  taskWithDate: (t) => `• ${t.title}${t.dueDate ? ` (${t.dueDate})` : ''}`,
  taskPlain: (t) => `• ${t.title}`,

  settings: ({ timezone, reminders }) =>
    `🌍 Timezone: ${timezone}\n⏰ Reminders: ${reminders}\n\nChange these in the app's Settings.`,
  remindersAt: (hour) => `daily summary at ${twoDigit(hour)}:00`,
  remindersOff: 'off',

  help: [
    'Send me any text and it lands in your Inbox.',
    '',
    '/app — open the planner',
    '/inbox — new inbox items',
    '/today — due and overdue tasks',
    '/settings — timezone and reminders',
  ].join('\n'),

  unknownCommand: 'Unknown command — try /help. Any other text lands in your Inbox.',
  savedToInbox: '✅ Saved to Inbox',
  captionSaved: "ℹ️ I saved the caption — the attachment itself isn't stored (text only for now).",
  onlyText: 'I can only handle text right now — send me a message and it lands in your Inbox.',
  truncated: '…(truncated)',

  itemGone: 'This item no longer exists',
  deletedMessage: '🗑 Deleted',
  deletedToast: 'Deleted',
  markedAs: (type) => `Marked as ${en[typeKey(type)]}`,

  typeNote: 'Note',
  typeIdea: 'Idea',
  typeTask: 'Task',
  delete: '🗑 Delete',

  digestHeading: '🌅 Your day:',

  somethingWrong: '😔 Something went wrong — please try that again.',

  botShortDescription: 'Capture thoughts in a message, organise them into tasks and projects, get a daily summary.',
  botDescription:
    'A personal planner that lives inside Telegram.\n\n' +
    '• Message the bot to capture anything in two seconds — it lands in your Inbox.\n' +
    '• Open the Mini App to turn inbox items into tasks and projects.\n' +
    '• Get one short summary of your day each morning.\n\n' +
    'Press Start to begin.',
};

const ru: BotStrings = {
  openPlanner: '📋 Открыть планер',

  startNew: (name) =>
    `👋 Привет${name ? `, ${name}` : ''}! Я твой планер.\n\n` +
    'Пришли мне любое сообщение — мысль, задачу, ссылку — и оно попадёт в Входящие. ' +
    'Открой приложение (кнопка 📋 ниже), чтобы превращать входящие в задачи и проекты, ' +
    'а каждое утро я буду присылать короткую сводку дня.',
  startBack: (name) => `👋 Привет${name ? `, ${name}` : ''}! Это твой планер.`,
  appOpen: 'Открой свой планер:',

  inboxEmpty: 'Во входящих пусто — пришли сообщение, чтобы что-нибудь записать.',
  inboxHeader: (n) =>
    `📥 ${plural('ru', n, {
      one: '# новый пункт',
      few: '# новых пункта',
      many: '# новых пунктов',
      other: '# новых пунктов',
    })}:`,

  overdueHeading: '🔴 Просрочено:',
  dueTodayHeading: '📅 Сегодня:',
  nothingDueToday: '✨ На сегодня ничего — можно выдохнуть.',
  taskWithDate: (t) => `• ${t.title}${t.dueDate ? ` (${t.dueDate})` : ''}`,
  taskPlain: (t) => `• ${t.title}`,

  settings: ({ timezone, reminders }) =>
    `🌍 Часовой пояс: ${timezone}\n⏰ Напоминания: ${reminders}\n\nИзменить можно в настройках приложения.`,
  remindersAt: (hour) => `сводка дня в ${twoDigit(hour)}:00`,
  remindersOff: 'выключены',

  help: [
    'Пришли мне любой текст — он попадёт во Входящие.',
    '',
    '/app — открыть планер',
    '/inbox — новые входящие',
    '/today — задачи на сегодня и просроченные',
    '/settings — часовой пояс и напоминания',
  ].join('\n'),

  unknownCommand: 'Неизвестная команда — попробуй /help. Любой другой текст попадёт во Входящие.',
  savedToInbox: '✅ Сохранено во Входящие',
  captionSaved: 'ℹ️ Я сохранил подпись — само вложение не хранится (пока только текст).',
  onlyText: 'Пока я понимаю только текст — пришли сообщение, и оно попадёт во Входящие.',
  truncated: '…(обрезано)',

  itemGone: 'Этого пункта больше нет',
  deletedMessage: '🗑 Удалено',
  deletedToast: 'Удалено',
  markedAs: (type) => `Тип: ${ru[typeKey(type)]}`,

  typeNote: 'Заметка',
  typeIdea: 'Идея',
  typeTask: 'Задача',
  delete: '🗑 Удалить',

  digestHeading: '🌅 Твой день:',

  somethingWrong: '😔 Что-то пошло не так — попробуй ещё раз.',

  botShortDescription: 'Записывай мысли одним сообщением, разбирай их на задачи и проекты, получай сводку дня.',
  botDescription:
    'Личный планер прямо внутри Telegram.\n\n' +
    '• Напиши боту, чтобы за две секунды что-нибудь записать — попадёт во Входящие.\n' +
    '• Открой мини-приложение, чтобы превращать входящие в задачи и проекты.\n' +
    '• Каждое утро получай короткую сводку дня.\n\n' +
    'Нажми «Старт», чтобы начать.',
};

const uk: BotStrings = {
  openPlanner: '📋 Відкрити планер',

  startNew: (name) =>
    `👋 Привіт${name ? `, ${name}` : ''}! Я твій планер.\n\n` +
    'Надішли мені будь-яке повідомлення — думку, завдання, посилання — і воно потрапить у Вхідні. ' +
    'Відкрий застосунок (кнопка 📋 нижче), щоб перетворювати вхідні на завдання та проєкти, ' +
    'а щоранку я надсилатиму коротку зведення дня.',
  startBack: (name) => `👋 Привіт${name ? `, ${name}` : ''}! Це твій планер.`,
  appOpen: 'Відкрий свій планер:',

  inboxEmpty: 'У вхідних порожньо — надішли повідомлення, щоб щось записати.',
  inboxHeader: (n) =>
    `📥 ${plural('uk', n, {
      one: '# новий пункт',
      few: '# нові пункти',
      many: '# нових пунктів',
      other: '# нових пунктів',
    })}:`,

  overdueHeading: '🔴 Прострочено:',
  dueTodayHeading: '📅 Сьогодні:',
  nothingDueToday: '✨ На сьогодні нічого — можна видихнути.',
  taskWithDate: (t) => `• ${t.title}${t.dueDate ? ` (${t.dueDate})` : ''}`,
  taskPlain: (t) => `• ${t.title}`,

  settings: ({ timezone, reminders }) =>
    `🌍 Часовий пояс: ${timezone}\n⏰ Нагадування: ${reminders}\n\nЗмінити можна в налаштуваннях застосунку.`,
  remindersAt: (hour) => `зведення дня о ${twoDigit(hour)}:00`,
  remindersOff: 'вимкнені',

  help: [
    'Надішли мені будь-який текст — він потрапить у Вхідні.',
    '',
    '/app — відкрити планер',
    '/inbox — нові вхідні',
    '/today — завдання на сьогодні та прострочені',
    '/settings — часовий пояс і нагадування',
  ].join('\n'),

  unknownCommand: 'Невідома команда — спробуй /help. Будь-який інший текст потрапить у Вхідні.',
  savedToInbox: '✅ Збережено у Вхідні',
  captionSaved: 'ℹ️ Я зберіг підпис — саме вкладення не зберігається (поки лише текст).',
  onlyText: 'Поки я розумію лише текст — надішли повідомлення, і воно потрапить у Вхідні.',
  truncated: '…(обрізано)',

  itemGone: 'Цього пункту більше немає',
  deletedMessage: '🗑 Видалено',
  deletedToast: 'Видалено',
  markedAs: (type) => `Тип: ${uk[typeKey(type)]}`,

  typeNote: 'Нотатка',
  typeIdea: 'Ідея',
  typeTask: 'Завдання',
  delete: '🗑 Видалити',

  digestHeading: '🌅 Твій день:',

  somethingWrong: '😔 Щось пішло не так — спробуй ще раз.',

  botShortDescription: 'Занотовуй думки одним повідомленням, розбирай їх на завдання та проєкти, отримуй зведення дня.',
  botDescription:
    'Особистий планер прямо в Telegram.\n\n' +
    '• Напиши боту, щоб за дві секунди щось записати — потрапить у Вхідні.\n' +
    '• Відкрий міні-застосунок, щоб перетворювати вхідні на завдання та проєкти.\n' +
    '• Щоранку отримуй коротке зведення дня.\n\n' +
    'Натисни «Старт», щоб почати.',
};

function typeKey(type: InboxType): 'typeNote' | 'typeIdea' | 'typeTask' {
  return type === 'idea' ? 'typeIdea' : type === 'task' ? 'typeTask' : 'typeNote';
}

const CATALOG: Record<Locale, BotStrings> = { en, ru, uk };

export function bt(locale: Locale): BotStrings {
  return CATALOG[locale];
}
