import { plural } from '@shared/i18n';
import type { Strings } from './types';

export const en: Strings = {
  common: {
    retry: 'Retry',
    offline: 'Offline — showing your last saved view',
    errorLoad: "Couldn't load this. Check your connection.",
    close: 'Close',
    save: 'Save',
    add: 'Add',
    edit: 'Edit',
    delete: 'Delete',
  },

  tabs: { home: 'Home', inbox: 'Inbox', tasks: 'Tasks', projects: 'Projects' },

  shell: {
    notInTelegram: "This app lives inside Telegram. Open it from your planner bot's menu button.",
    plannerTitle: 'Planner',
    sessionExpired: 'Session expired — close and reopen the app.',
  },

  sections: {
    overdue: { title: 'Overdue', hint: 'Past its due date' },
    dueToday: { title: 'Due today', hint: 'What you committed to today' },
    quickWins: { title: 'Quick wins', hint: 'Flagged as 10–15 minutes' },
    highPriority: { title: 'High priority', hint: 'Marked high, whatever the date' },
    noDate: { title: 'No date', hint: 'Open work with no due date' },
    projects: { title: 'Active projects', hint: 'With progress bars' },
    inbox: { title: 'Inbox nudge', hint: 'A reminder of uncaptured items' },
  },

  home: {
    greeting: (h) =>
      h < 5 ? 'Still up' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening',
    streakToday: (d) => `${d}-day streak — today counted`,
    streakPending: (d) => `${d}-day streak — nothing done today yet`,
    nothingNeedsYou: 'Nothing needs you right now.',
    summary: ({ overdue, dueToday, noDate }) =>
      [
        overdue > 0 ? `${overdue} overdue` : null,
        dueToday > 0 ? `${dueToday} due today` : null,
        noDate > 0 ? `${noDate} undated` : null,
      ]
        .filter(Boolean)
        .join(' · '),
    allSectionsOff: 'Every section is switched off — turn some back on in Settings.',
    nothingOnPlate:
      'Nothing on your plate. Add something with + Today, or capture a thought by messaging the bot.',
    countedHeading: (title, n) => `${title} · ${n}`,
    inboxNudge: (n) => `${plural('en', n, { one: '# new item', other: '# new items' })} in your inbox`,
    todayButton: '+ Today',
    settingsAria: 'Settings',
    addForToday: 'Add for today',
    addForTodayField: 'What do you need to do today?',
    editTask: 'Edit task',
    projectProgress: (done, total) => `${done}/${total}`,
  },

  tasks: {
    searchPlaceholder: 'Search tasks…',
    addTask: '+ Task',
    filter: { all: 'All', today: 'Today', overdue: 'Overdue', week: 'Week' },
    allProjects: 'All projects',
    noneMatch: 'No tasks match. Capture thoughts via the bot, or add one with + Task.',
    group: { todo: 'To do', in_progress: 'In progress', blocked: 'Blocked', done: 'Done' },
    newTask: 'New task',
    addTaskSubmit: 'Add task',
    deleteTaskPill: 'Delete task',
    confirmDelete: 'Delete this task?',
    completeAria: 'Complete task',
    reopenAria: 'Reopen task',
    quickWinTooltip: 'Quick win — 10–15 minutes',
  },

  taskSheet: {
    title: 'Title',
    titlePlaceholder: 'What needs doing?',
    quickWin: 'Quick win',
    notes: 'Notes',
    notesPlaceholder: 'Details, links, context…',
    status: 'Status',
    statusOptions: { todo: 'To do', in_progress: 'Doing', blocked: 'Blocked', done: 'Done' },
    priority: 'Priority',
    priorityOptions: { high: 'High', medium: 'Medium', low: 'Low' },
    dueDate: 'Due date',
    project: 'Project',
    noProject: 'No project',
  },

  inbox: {
    view: { new: 'New', processed: 'Processed' },
    add: '+ Add',
    emptyNew: 'Nothing in your inbox — send the bot a message and it lands here.',
    emptyProcessed: 'Nothing processed yet — convert an inbox item to see it here.',
    type: { note: 'Note', idea: 'Idea', task: 'Task' },
    toTask: '→ Task',
    toProject: '→ Project',
    deleteAria: 'Delete',
    delete: 'Delete',
    confirmDelete: 'Delete this inbox item?',
    becameTask: 'became a task',
    becameProject: 'became a project',
    convertToTask: 'Convert to task',
    createTask: 'Create task',
    convertToProject: 'Convert to project',
    createProject: 'Create project',
    goal: 'Goal',
    goalPlaceholder: 'What does done look like?',
    addToInbox: 'Add to inbox',
    whatsOnMind: "What's on your mind?",
  },

  projects: {
    title: 'Projects',
    add: '+ Project',
    empty: 'No projects yet — group related tasks under one goal.',
    status: { active: 'Active', paused: 'Paused', done: 'Done', archived: 'Archived' },
    tasksDone: (done, total) => `${done}/${total} tasks done`,
    newProject: 'New project',
    createProject: 'Create project',
    projectTitle: 'Title',
    goal: 'Goal',
    goalPlaceholder: 'What does done look like?',
  },

  projectDetail: {
    back: '‹ Projects',
    edit: 'Edit',
    tasksHeader: (done, total) => `Tasks · ${done}/${total} done`,
    addTask: '+ Task',
    noTasksYet: 'No tasks yet — add the first step.',
    newTaskIn: (project) => `New task in ${project}`,
    editProject: 'Edit project',
    editTask: 'Edit task',
    save: 'Save',
    status: 'Status',
    statusOptions: { active: 'Active', paused: 'Paused', done: 'Done', archived: 'Archived' },
    deleteProject: 'Delete project',
    confirmDeleteProject: 'Delete this project? Its tasks are kept and detached.',
  },

  settings: {
    back: '‹ Home',
    title: 'Settings',
    homeScreen: 'Home screen',
    reset: 'Reset',
    homeScreenHint:
      'Choose which sections appear, and in what order. Empty sections stay hidden either way.',
    showAria: (title) => `Show ${title}`,
    hideAria: (title) => `Hide ${title}`,
    moveUpAria: (title) => `Move ${title} up`,
    moveDownAria: (title) => `Move ${title} down`,
    hidden: 'Hidden',
    reminders: 'Reminders',
    dailyDigest: 'Daily digest',
    dailyDigestHint: 'One message a day, only when something is due',
    sendAt: 'Send at',
    timesIn: (tz) => `Times are in ${tz}.`,
    language: 'Language',
    languageAuto: 'Automatic',
    languageAutoDetected: (name) => `Automatic — ${name}`,
  },

  errors: {
    saveSetting: "Couldn't save that setting",
    saveChange: "Couldn't save the change",
    createTask: "Couldn't create the task",
    deleteTask: "Couldn't delete the task",
    updateItem: "Couldn't update the item",
    deleteItem: "Couldn't delete the item",
    convertItem: "Couldn't convert the item",
    addItem: "Couldn't add the item",
    createProject: "Couldn't create the project",
    saveProject: "Couldn't save the project",
    deleteProject: "Couldn't delete the project",
  },

  time: {
    now: 'now',
    minutes: (n) => `${n}m`,
    hours: (n) => `${n}h`,
    days: (n) => `${n}d`,
  },

  dueChip: { today: 'Today' },
};
