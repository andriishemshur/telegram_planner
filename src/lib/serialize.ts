import type { InboxRow, ProjectRow, TaskRow, UserRow } from '../db/scoped';
import type {
  ApiInboxItem,
  HomeSectionId,
  ApiProject,
  ApiTask,
  ApiUser,
  InboxSource,
  InboxStatus,
  InboxType,
  ProjectStatus,
  TaskPriority,
  TaskStatus,
} from '../../shared/types';
import { homeLayoutSchema } from '../../shared/schemas';
import { isLocale, resolveLocale } from '../../shared/i18n';
import { toIso } from './dates';

/**
 * Stored layout, or null if absent/corrupt. Parsed defensively: it's free-form
 * JSON in a text column, and a bad row should fall back to the default layout
 * rather than break the whole response.
 */
export function parseHomeLayout(raw: string | null): HomeSectionId[] | null {
  if (!raw) return null;
  try {
    const parsed = homeLayoutSchema.safeParse(JSON.parse(raw));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export function userToApi(u: UserRow): ApiUser {
  return {
    id: u.id,
    telegramId: u.telegramId,
    username: u.username,
    firstName: u.firstName,
    lastName: u.lastName,
    timezone: u.timezone,
    remindersEnabled: u.remindersEnabled,
    reminderHour: u.reminderHour,
    homeLayout: parseHomeLayout(u.homeLayout),
    locale: isLocale(u.locale) ? u.locale : null,
    resolvedLocale: resolveLocale(u.locale, u.languageCode),
    createdAt: toIso(u.createdAt),
  };
}

export function inboxToApi(i: InboxRow): ApiInboxItem {
  return {
    id: i.id,
    title: i.title,
    body: i.body,
    type: i.type as InboxType,
    status: i.status as InboxStatus,
    source: i.source as InboxSource,
    convertedTaskId: i.convertedTaskId,
    convertedProjectId: i.convertedProjectId,
    processedAt: toIso(i.processedAt),
    createdAt: toIso(i.createdAt),
    updatedAt: toIso(i.updatedAt),
  };
}

export function taskToApi(t: TaskRow): ApiTask {
  return {
    id: t.id,
    title: t.title,
    notes: t.notes,
    status: t.status as TaskStatus,
    priority: t.priority as TaskPriority,
    quick: t.quick,
    dueDate: t.dueDate,
    projectId: t.projectId,
    position: t.position,
    createdAt: toIso(t.createdAt),
    updatedAt: toIso(t.updatedAt),
    completedAt: toIso(t.completedAt),
  };
}

export function projectToApi(p: ProjectRow): ApiProject {
  return {
    id: p.id,
    title: p.title,
    goal: p.goal,
    status: p.status as ProjectStatus,
    dueDate: p.dueDate,
    notes: p.notes,
    position: p.position,
    createdAt: toIso(p.createdAt),
    updatedAt: toIso(p.updatedAt),
    completedAt: toIso(p.completedAt),
  };
}
