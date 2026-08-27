import { z } from 'zod';

export const inboxType = z.enum(['task', 'idea', 'note']);
export const inboxStatus = z.enum(['new', 'processed']);
export const inboxSource = z.enum(['bot', 'miniapp']);
export const taskStatus = z.enum(['todo', 'in_progress', 'done', 'blocked']);
export const taskPriority = z.enum(['high', 'medium', 'low']);
export const projectStatus = z.enum(['active', 'paused', 'done', 'archived']);

/** Sections the Home dashboard can render, in their canonical order. */
export const homeSectionId = z.enum([
  'overdue',
  'dueToday',
  'quickWins',
  'highPriority',
  'noDate',
  'projects',
  'inbox',
]);

/** A saved Home layout: which sections are shown, in which order. */
export const homeLayoutSchema = z
  .array(homeSectionId)
  .max(20)
  .refine((ids) => new Set(ids).size === ids.length, {
    message: 'Sections must not repeat',
  });

export const dateString = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, 'Expected YYYY-MM-DD');

const title = z
  .string()
  .trim()
  .min(1, 'Title is required')
  .max(500, 'Title must be 500 characters or fewer');
const longText = z.string().max(10_000, 'Must be 10,000 characters or fewer');

const ianaTimezone = z.string().refine(
  (tz) => {
    try {
      new Intl.DateTimeFormat('en-CA', { timeZone: tz });
      return true;
    } catch {
      return false;
    }
  },
  { message: 'Not a valid IANA timezone' },
);

// PATCH bodies: an absent key means "unchanged", an explicit null means "clear it".
// Hence .nullable().optional() on clearable fields.

export const patchMeSchema = z
  .object({
    timezone: ianaTimezone.optional(),
    remindersEnabled: z.boolean().optional(),
    reminderHour: z.number().int().min(0).max(23).optional(),
    // null restores the default layout
    homeLayout: homeLayoutSchema.nullable().optional(),
    // null restores auto-detection from the Telegram language
    locale: z.enum(['en', 'ru', 'uk']).nullable().optional(),
  })
  .strict();

export const createInboxSchema = z
  .object({
    title,
    body: longText.nullable().optional(),
    type: inboxType.optional(),
  })
  .strict();

export const patchInboxSchema = z
  .object({
    title: title.optional(),
    body: longText.nullable().optional(),
    type: inboxType.optional(),
  })
  .strict();

export const convertInboxSchema = z.discriminatedUnion('target', [
  z
    .object({
      target: z.literal('task'),
      title: title.optional(),
      notes: longText.nullable().optional(),
      priority: taskPriority.optional(),
      quick: z.boolean().optional(),
      dueDate: dateString.nullable().optional(),
      projectId: z.string().optional(),
    })
    .strict(),
  z
    .object({
      target: z.literal('project'),
      title: title.optional(),
      goal: longText.nullable().optional(),
      dueDate: dateString.nullable().optional(),
      notes: longText.nullable().optional(),
    })
    .strict(),
]);

export const createTaskSchema = z
  .object({
    title,
    notes: longText.nullable().optional(),
    status: taskStatus.optional(),
    priority: taskPriority.optional(),
    quick: z.boolean().optional(),
    dueDate: dateString.nullable().optional(),
    projectId: z.string().nullable().optional(),
  })
  .strict();

export const patchTaskSchema = z
  .object({
    title: title.optional(),
    notes: longText.nullable().optional(),
    status: taskStatus.optional(),
    priority: taskPriority.optional(),
    quick: z.boolean().optional(),
    dueDate: dateString.nullable().optional(),
    projectId: z.string().nullable().optional(),
  })
  .strict();

export const createProjectSchema = z
  .object({
    title,
    goal: longText.nullable().optional(),
    status: projectStatus.optional(),
    dueDate: dateString.nullable().optional(),
    notes: longText.nullable().optional(),
  })
  .strict();

export const patchProjectSchema = z
  .object({
    title: title.optional(),
    goal: longText.nullable().optional(),
    status: projectStatus.optional(),
    dueDate: dateString.nullable().optional(),
    notes: longText.nullable().optional(),
  })
  .strict();

export const listInboxQuerySchema = z.object({
  status: z.enum(['new', 'processed', 'all']).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  cursor: z.string().optional(),
});

export const listTasksQuerySchema = z.object({
  status: taskStatus.optional(),
  projectId: z.string().optional(),
  due: z.enum(['today', 'overdue', 'week']).optional(),
  quick: z.enum(['true', 'false']).optional(),
  q: z.string().max(200).optional(),
  limit: z.coerce.number().int().min(1).max(200).optional(),
  cursor: z.string().optional(),
});

export const listProjectsQuerySchema = z.object({
  status: projectStatus.optional(),
});
