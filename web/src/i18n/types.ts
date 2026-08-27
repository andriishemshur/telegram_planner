import type { HomeSectionId } from '@shared/types';

/**
 * The Mini App string contract. Every locale file (`en.ts`, `ru.ts`, `uk.ts`)
 * must satisfy this exactly, so a missing or renamed key is a compile error
 * rather than a silent English fallback.
 *
 * Plain strings for fixed copy; functions for anything parameterised. Counts
 * that vary by grammatical number take the raw `n` and call `plural()` from
 * `@shared/i18n` inside the locale file, where the forms live.
 */
export type Strings = {
  common: {
    retry: string;
    offline: string;
    errorLoad: string;
    close: string;
    save: string;
    add: string;
    edit: string;
    delete: string;
  };

  tabs: Record<'home' | 'inbox' | 'tasks' | 'projects', string>;

  shell: {
    notInTelegram: string;
    plannerTitle: string;
    sessionExpired: string;
  };

  sections: Record<HomeSectionId, { title: string; hint: string }>;

  home: {
    greeting: (hour: number) => string;
    streakToday: (days: number) => string;
    streakPending: (days: number) => string;
    nothingNeedsYou: string;
    summary: (p: { overdue: number; dueToday: number; noDate: number }) => string;
    allSectionsOff: string;
    nothingOnPlate: string;
    countedHeading: (title: string, n: number) => string;
    inboxNudge: (n: number) => string;
    todayButton: string;
    settingsAria: string;
    addForToday: string;
    addForTodayField: string;
    editTask: string;
    projectProgress: (done: number, total: number) => string;
  };

  tasks: {
    searchPlaceholder: string;
    addTask: string;
    filter: Record<'all' | 'today' | 'overdue' | 'week', string>;
    allProjects: string;
    noneMatch: string;
    group: Record<'todo' | 'in_progress' | 'blocked' | 'done', string>;
    newTask: string;
    addTaskSubmit: string;
    deleteTaskPill: string;
    confirmDelete: string;
    completeAria: string;
    reopenAria: string;
    quickWinTooltip: string;
  };

  taskSheet: {
    title: string;
    titlePlaceholder: string;
    quickWin: string;
    notes: string;
    notesPlaceholder: string;
    status: string;
    statusOptions: Record<'todo' | 'in_progress' | 'blocked' | 'done', string>;
    priority: string;
    priorityOptions: Record<'high' | 'medium' | 'low', string>;
    dueDate: string;
    project: string;
    noProject: string;
  };

  inbox: {
    view: Record<'new' | 'processed', string>;
    add: string;
    emptyNew: string;
    emptyProcessed: string;
    type: Record<'note' | 'idea' | 'task', string>;
    toTask: string;
    toProject: string;
    deleteAria: string;
    delete: string;
    confirmDelete: string;
    becameTask: string;
    becameProject: string;
    convertToTask: string;
    createTask: string;
    convertToProject: string;
    createProject: string;
    goal: string;
    goalPlaceholder: string;
    addToInbox: string;
    whatsOnMind: string;
  };

  projects: {
    title: string;
    add: string;
    empty: string;
    status: Record<'active' | 'paused' | 'done' | 'archived', string>;
    tasksDone: (done: number, total: number) => string;
    newProject: string;
    createProject: string;
    projectTitle: string;
    goal: string;
    goalPlaceholder: string;
  };

  projectDetail: {
    back: string;
    edit: string;
    tasksHeader: (done: number, total: number) => string;
    addTask: string;
    noTasksYet: string;
    newTaskIn: (project: string) => string;
    editProject: string;
    editTask: string;
    save: string;
    status: string;
    statusOptions: Record<'active' | 'paused' | 'done' | 'archived', string>;
    deleteProject: string;
    confirmDeleteProject: string;
  };

  settings: {
    back: string;
    title: string;
    homeScreen: string;
    reset: string;
    homeScreenHint: string;
    showAria: (title: string) => string;
    hideAria: (title: string) => string;
    moveUpAria: (title: string) => string;
    moveDownAria: (title: string) => string;
    hidden: string;
    reminders: string;
    dailyDigest: string;
    dailyDigestHint: string;
    sendAt: string;
    timesIn: (tz: string) => string;
    language: string;
    languageAuto: string;
    languageAutoDetected: (name: string) => string;
  };

  errors: {
    saveSetting: string;
    saveChange: string;
    createTask: string;
    deleteTask: string;
    updateItem: string;
    deleteItem: string;
    convertItem: string;
    addItem: string;
    createProject: string;
    saveProject: string;
    deleteProject: string;
  };

  /** Relative-time units for `relativeTime()` in components/Chips. */
  time: {
    now: string;
    minutes: (n: number) => string;
    hours: (n: number) => string;
    days: (n: number) => string;
  };

  dueChip: {
    today: string;
  };
};
