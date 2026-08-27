import type { z } from 'zod';
import type { Locale } from './i18n';
import type {
  homeSectionId,
  inboxSource,
  inboxStatus,
  inboxType,
  projectStatus,
  taskPriority,
  taskStatus,
} from './schemas';

export type InboxType = z.infer<typeof inboxType>;
export type InboxStatus = z.infer<typeof inboxStatus>;
export type InboxSource = z.infer<typeof inboxSource>;
export type TaskStatus = z.infer<typeof taskStatus>;
export type TaskPriority = z.infer<typeof taskPriority>;
export type ProjectStatus = z.infer<typeof projectStatus>;
export type HomeSectionId = z.infer<typeof homeSectionId>;

// API wire shapes (camelCase, timestamps as ISO-8601 UTC strings, dueDate as YYYY-MM-DD)

export type ApiUser = {
  id: string;
  telegramId: string;
  username: string | null;
  firstName: string | null;
  lastName: string | null;
  timezone: string;
  remindersEnabled: boolean;
  reminderHour: number;
  /** null means "use the default layout". */
  homeLayout: HomeSectionId[] | null;
  /** Explicit UI-language override; null means "auto-detect". */
  locale: Locale | null;
  /** What the app should actually render in — override, else auto from Telegram. */
  resolvedLocale: Locale;
  createdAt: string;
};

export type ApiMe = {
  user: ApiUser;
  counts: {
    inboxNew: number;
    tasksTodo: number;
    tasksOverdue: number;
    projectsActive: number;
  };
};

export type ApiInboxItem = {
  id: string;
  title: string;
  body: string | null;
  type: InboxType;
  status: InboxStatus;
  source: InboxSource;
  convertedTaskId: string | null;
  convertedProjectId: string | null;
  processedAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ApiTask = {
  id: string;
  title: string;
  notes: string | null;
  status: TaskStatus;
  priority: TaskPriority;
  quick: boolean;
  dueDate: string | null;
  projectId: string | null;
  position: number;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
};

export type ApiProject = {
  id: string;
  title: string;
  goal: string | null;
  status: ProjectStatus;
  dueDate: string | null;
  notes: string | null;
  position: number;
  createdAt: string;
  updatedAt: string;
  completedAt: string | null;
};

export type ApiList<T> = { items: T[]; nextCursor: string | null };

export type ApiProjectWithProgress = ApiProject & {
  progress: { done: number; total: number };
};

export type ApiStreak = { days: number; completedToday: boolean };

/** Everything the Home dashboard needs, in one round trip. */
export type ApiHome = {
  overdue: ApiTask[];
  dueToday: ApiTask[];
  quickWins: ApiTask[];
  highPriority: ApiTask[];
  noDate: ApiTask[];
  projects: ApiProjectWithProgress[];
  streak: ApiStreak;
  counts: ApiMe['counts'];
  today: string;
  /** Resolved layout — the user's saved order, or the default. */
  layout: HomeSectionId[];
};

export type ApiError = {
  error: { code: string; message: string; details?: unknown };
};
