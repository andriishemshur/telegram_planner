import { plural } from '@shared/i18n';
import type { Strings } from './types';

export const uk: Strings = {
  common: {
    retry: 'Повторити',
    offline: 'Немає мережі — показуємо останнє збережене',
    errorLoad: "Не вдалося завантажити. Перевірте з'єднання.",
    close: 'Закрити',
    save: 'Зберегти',
    add: 'Додати',
    edit: 'Змінити',
    delete: 'Видалити',
  },

  tabs: { home: 'Головна', inbox: 'Вхідні', tasks: 'Завдання', projects: 'Проєкти' },

  shell: {
    notInTelegram: 'Цей застосунок працює всередині Telegram. Відкрийте його через кнопку меню в бота-планера.',
    plannerTitle: 'Планер',
    sessionExpired: 'Сесія завершилася — закрийте та відкрийте застосунок знову.',
  },

  sections: {
    overdue: { title: 'Прострочено', hint: 'Термін уже минув' },
    dueToday: { title: 'На сьогодні', hint: 'Те, що заплановано на сьогодні' },
    quickWins: { title: 'Швидкі справи', hint: 'Позначені як 10–15 хвилин' },
    highPriority: { title: 'Високий пріоритет', hint: 'Позначені важливими, незалежно від терміну' },
    noDate: { title: 'Без дати', hint: 'Завдання без терміну' },
    projects: { title: 'Активні проєкти', hint: 'З індикатором прогресу' },
    inbox: { title: 'Вхідні', hint: 'Нагадування про незаписане' },
  },

  home: {
    greeting: (h) =>
      h < 5 ? 'Ще не спиш' : h < 12 ? 'Доброго ранку' : h < 18 ? 'Добрий день' : 'Добрий вечір',
    streakToday: (d) => `${d} дн. поспіль — сьогодні зараховано`,
    streakPending: (d) => `${d} дн. поспіль — сьогодні ще нічого`,
    nothingNeedsYou: 'Зараз нічого термінового.',
    summary: ({ overdue, dueToday, noDate }) =>
      [
        overdue > 0 ? `${overdue} прострочено` : null,
        dueToday > 0 ? `${dueToday} на сьогодні` : null,
        noDate > 0 ? `${noDate} без дати` : null,
      ]
        .filter(Boolean)
        .join(' · '),
    allSectionsOff: 'Усі розділи вимкнено — увімкніть щось у налаштуваннях.',
    nothingOnPlate: 'Справ немає. Додайте через «+ Сьогодні» або надішліть думку боту.',
    countedHeading: (title, n) => `${title} · ${n}`,
    inboxNudge: (n) =>
      `${plural('uk', n, {
        one: '# новий пункт',
        few: '# нові пункти',
        many: '# нових пунктів',
        other: '# нових пунктів',
      })} у вхідних`,
    todayButton: '+ Сьогодні',
    settingsAria: 'Налаштування',
    addForToday: 'Додати на сьогодні',
    addForTodayField: 'Що потрібно зробити сьогодні?',
    editTask: 'Змінити завдання',
    projectProgress: (done, total) => `${done}/${total}`,
  },

  tasks: {
    searchPlaceholder: 'Пошук завдань…',
    addTask: '+ Завдання',
    filter: { all: 'Усі', today: 'Сьогодні', overdue: 'Прострочено', week: 'Тиждень' },
    allProjects: 'Усі проєкти',
    noneMatch: 'Немає відповідних завдань. Записуйте через бота або додайте через «+ Завдання».',
    group: { todo: 'До виконання', in_progress: 'У роботі', blocked: 'Заблоковано', done: 'Готово' },
    newTask: 'Нове завдання',
    addTaskSubmit: 'Додати',
    deleteTaskPill: 'Видалити завдання',
    confirmDelete: 'Видалити це завдання?',
    completeAria: 'Виконати завдання',
    reopenAria: 'Повернути в роботу',
    quickWinTooltip: 'Швидка справа — 10–15 хвилин',
  },

  taskSheet: {
    title: 'Назва',
    titlePlaceholder: 'Що потрібно зробити?',
    quickWin: 'Швидка справа',
    notes: 'Нотатки',
    notesPlaceholder: 'Деталі, посилання, контекст…',
    status: 'Статус',
    statusOptions: { todo: 'До виконання', in_progress: 'У роботі', blocked: 'Заблоковано', done: 'Готово' },
    priority: 'Пріоритет',
    priorityOptions: { high: 'Високий', medium: 'Середній', low: 'Низький' },
    dueDate: 'Термін',
    project: 'Проєкт',
    noProject: 'Без проєкту',
  },

  inbox: {
    view: { new: 'Нові', processed: 'Оброблені' },
    add: '+ Додати',
    emptyNew: "Вхідні порожні — напишіть боту, і повідомлення з'явиться тут.",
    emptyProcessed: 'Поки нічого не оброблено — перетворіть пункт вхідних, щоб побачити його тут.',
    type: { note: 'Нотатка', idea: 'Ідея', task: 'Завдання' },
    toTask: '→ Завдання',
    toProject: '→ Проєкт',
    deleteAria: 'Видалити',
    delete: 'Видалити',
    confirmDelete: 'Видалити цей пункт вхідних?',
    becameTask: 'стало завданням',
    becameProject: 'стало проєктом',
    convertToTask: 'Перетворити на завдання',
    createTask: 'Створити завдання',
    convertToProject: 'Перетворити на проєкт',
    createProject: 'Створити проєкт',
    goal: 'Мета',
    goalPlaceholder: 'Який вигляд має результат?',
    addToInbox: 'Додати у вхідні',
    whatsOnMind: 'Про що думаєте?',
  },

  projects: {
    title: 'Проєкти',
    add: '+ Проєкт',
    empty: "Проєктів поки немає — об'єднайте пов'язані завдання однією метою.",
    status: { active: 'Активний', paused: 'На паузі', done: 'Готовий', archived: 'В архіві' },
    tasksDone: (done, total) => `${done} з ${total} готово`,
    newProject: 'Новий проєкт',
    createProject: 'Створити проєкт',
    projectTitle: 'Назва',
    goal: 'Мета',
    goalPlaceholder: 'Який вигляд має результат?',
  },

  projectDetail: {
    back: '‹ Проєкти',
    edit: 'Змінити',
    tasksHeader: (done, total) => `Завдання · ${done}/${total} готово`,
    addTask: '+ Завдання',
    noTasksYet: 'Завдань поки немає — додайте перший крок.',
    newTaskIn: (project) => `Нове завдання в «${project}»`,
    editProject: 'Змінити проєкт',
    editTask: 'Змінити завдання',
    save: 'Зберегти',
    status: 'Статус',
    statusOptions: { active: 'Активний', paused: 'На паузі', done: 'Готовий', archived: 'В архіві' },
    deleteProject: 'Видалити проєкт',
    confirmDeleteProject: 'Видалити проєкт? Його завдання збережуться та відкріпляться.',
  },

  settings: {
    back: '‹ Головна',
    title: 'Налаштування',
    homeScreen: 'Головний екран',
    reset: 'Скинути',
    homeScreenHint:
      'Виберіть, які розділи показувати та в якому порядку. Порожні розділи все одно приховані.',
    showAria: (title) => `Показати «${title}»`,
    hideAria: (title) => `Приховати «${title}»`,
    moveUpAria: (title) => `Перемістити «${title}» вгору`,
    moveDownAria: (title) => `Перемістити «${title}» вниз`,
    hidden: 'Приховано',
    reminders: 'Нагадування',
    dailyDigest: 'Зведення дня',
    dailyDigestHint: 'Одне повідомлення на день, лише коли щось заплановано',
    sendAt: 'Надсилати о',
    timesIn: (tz) => `Час у часовому поясі ${tz}.`,
    language: 'Мова',
    languageAuto: 'Автоматично',
    languageAutoDetected: (name) => `Автоматично — ${name}`,
  },

  errors: {
    saveSetting: 'Не вдалося зберегти налаштування',
    saveChange: 'Не вдалося зберегти зміну',
    createTask: 'Не вдалося створити завдання',
    deleteTask: 'Не вдалося видалити завдання',
    updateItem: 'Не вдалося оновити пункт',
    deleteItem: 'Не вдалося видалити пункт',
    convertItem: 'Не вдалося перетворити пункт',
    addItem: 'Не вдалося додати пункт',
    createProject: 'Не вдалося створити проєкт',
    saveProject: 'Не вдалося зберегти проєкт',
    deleteProject: 'Не вдалося видалити проєкт',
  },

  time: {
    now: 'щойно',
    minutes: (n) => `${n} хв`,
    hours: (n) => `${n} год`,
    days: (n) => `${n} дн`,
  },

  dueChip: { today: 'Сьогодні' },
};
