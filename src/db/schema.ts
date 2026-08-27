import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

export const users = sqliteTable(
  'users',
  {
    id: text('id').primaryKey(),
    telegramId: text('telegram_id').notNull(),
    username: text('username'),
    firstName: text('first_name'),
    lastName: text('last_name'),
    languageCode: text('language_code'),
    /** Explicit UI-language override; NULL means "auto-detect from language_code". */
    locale: text('locale'),
    timezone: text('timezone').notNull().default('Europe/Prague'),
    remindersEnabled: integer('reminders_enabled', { mode: 'boolean' })
      .notNull()
      .default(true),
    reminderHour: integer('reminder_hour').notNull().default(9),
    lastDigestDate: text('last_digest_date'),
    /** JSON array of Home section ids; NULL means "use the default layout". */
    homeLayout: text('home_layout'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
    lastSeenAt: integer('last_seen_at'),
  },
  (t) => [
    uniqueIndex('users_telegram_id_idx').on(t.telegramId),
    check(
      'users_reminder_hour_check',
      sql`${t.reminderHour} BETWEEN 0 AND 23`,
    ),
    // `locale` deliberately has no DB check constraint: adding one to an
    // existing table forces a full rebuild of `users` (the tenancy root that
    // every other table has an FK into — risky on D1). Validation is Zod on the
    // API and isLocale() at every read; a bad value just falls back to auto.
  ],
);

export const projects = sqliteTable(
  'projects',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    title: text('title').notNull(),
    goal: text('goal'),
    status: text('status').notNull().default('active'),
    dueDate: text('due_date'),
    notes: text('notes'),
    position: real('position').notNull(),
    sourceInboxId: text('source_inbox_id'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
    completedAt: integer('completed_at'),
    deletedAt: integer('deleted_at'),
  },
  (t) => [
    index('projects_user_status_position_idx').on(t.userId, t.status, t.position),
    check(
      'projects_status_check',
      sql`${t.status} IN ('active', 'paused', 'done', 'archived')`,
    ),
  ],
);

export const tasks = sqliteTable(
  'tasks',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    title: text('title').notNull(),
    notes: text('notes'),
    status: text('status').notNull().default('todo'),
    priority: text('priority').notNull().default('medium'),
    /** Fits in a spare 10–15 minutes. A flag, not an estimate — guessing minutes is friction. */
    quick: integer('quick', { mode: 'boolean' }).notNull().default(false),
    dueDate: text('due_date'),
    projectId: text('project_id').references(() => projects.id, {
      onDelete: 'set null',
    }),
    position: real('position').notNull(),
    sourceInboxId: text('source_inbox_id'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
    completedAt: integer('completed_at'),
    deletedAt: integer('deleted_at'),
  },
  (t) => [
    index('tasks_user_status_position_idx').on(t.userId, t.status, t.position),
    index('tasks_user_project_idx').on(t.userId, t.projectId),
    index('tasks_user_due_date_idx').on(t.userId, t.dueDate),
    index('tasks_user_quick_idx').on(t.userId, t.quick),
    check(
      'tasks_status_check',
      sql`${t.status} IN ('todo', 'in_progress', 'done', 'blocked')`,
    ),
    check(
      'tasks_priority_check',
      sql`${t.priority} IN ('high', 'medium', 'low')`,
    ),
  ],
);

export const inboxItems = sqliteTable(
  'inbox_items',
  {
    id: text('id').primaryKey(),
    userId: text('user_id')
      .notNull()
      .references(() => users.id),
    title: text('title').notNull(),
    body: text('body'),
    type: text('type').notNull().default('note'),
    status: text('status').notNull().default('new'),
    source: text('source').notNull().default('bot'),
    telegramMessageId: integer('telegram_message_id'),
    convertedTaskId: text('converted_task_id').references(() => tasks.id),
    convertedProjectId: text('converted_project_id').references(
      () => projects.id,
    ),
    processedAt: integer('processed_at'),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
    deletedAt: integer('deleted_at'),
  },
  (t) => [
    index('inbox_user_status_created_idx').on(
      t.userId,
      t.status,
      sql`${t.createdAt} DESC`,
    ),
    check('inbox_type_check', sql`${t.type} IN ('task', 'idea', 'note')`),
    check('inbox_status_check', sql`${t.status} IN ('new', 'processed')`),
    check('inbox_source_check', sql`${t.source} IN ('bot', 'miniapp')`),
  ],
);

export const processedUpdates = sqliteTable('processed_updates', {
  updateId: integer('update_id').primaryKey(),
  createdAt: integer('created_at').notNull(),
});
