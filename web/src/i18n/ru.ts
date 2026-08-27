import { plural } from '@shared/i18n';
import type { Strings } from './types';

export const ru: Strings = {
  common: {
    retry: 'Повторить',
    offline: 'Нет сети — показываем последнее сохранённое',
    errorLoad: 'Не удалось загрузить. Проверьте соединение.',
    close: 'Закрыть',
    save: 'Сохранить',
    add: 'Добавить',
    edit: 'Изменить',
    delete: 'Удалить',
  },

  tabs: { home: 'Главная', inbox: 'Входящие', tasks: 'Задачи', projects: 'Проекты' },

  shell: {
    notInTelegram: 'Это приложение работает внутри Telegram. Откройте его через кнопку меню у бота-планера.',
    plannerTitle: 'Планер',
    sessionExpired: 'Сессия истекла — закройте и откройте приложение заново.',
  },

  sections: {
    overdue: { title: 'Просрочено', hint: 'Срок уже прошёл' },
    dueToday: { title: 'На сегодня', hint: 'То, что запланировано на сегодня' },
    quickWins: { title: 'Быстрые дела', hint: 'Отмечены как 10–15 минут' },
    highPriority: { title: 'Высокий приоритет', hint: 'Отмечены важными, вне зависимости от срока' },
    noDate: { title: 'Без даты', hint: 'Задачи без срока' },
    projects: { title: 'Активные проекты', hint: 'С индикатором прогресса' },
    inbox: { title: 'Входящие', hint: 'Напоминание о незаписанном' },
  },

  home: {
    greeting: (h) =>
      h < 5 ? 'Ещё не спишь' : h < 12 ? 'Доброе утро' : h < 18 ? 'Добрый день' : 'Добрый вечер',
    streakToday: (d) => `${d} дн. подряд — сегодня засчитано`,
    streakPending: (d) => `${d} дн. подряд — сегодня пока ничего`,
    nothingNeedsYou: 'Сейчас ничего срочного.',
    summary: ({ overdue, dueToday, noDate }) =>
      [
        overdue > 0 ? `${overdue} просрочено` : null,
        dueToday > 0 ? `${dueToday} на сегодня` : null,
        noDate > 0 ? `${noDate} без даты` : null,
      ]
        .filter(Boolean)
        .join(' · '),
    allSectionsOff: 'Все разделы выключены — включите что-нибудь в настройках.',
    nothingOnPlate: 'Дел нет. Добавьте через «+ Сегодня» или пришлите мысль боту.',
    countedHeading: (title, n) => `${title} · ${n}`,
    inboxNudge: (n) =>
      `${plural('ru', n, {
        one: '# новый пункт',
        few: '# новых пункта',
        many: '# новых пунктов',
        other: '# новых пунктов',
      })} во входящих`,
    todayButton: '+ Сегодня',
    settingsAria: 'Настройки',
    addForToday: 'Добавить на сегодня',
    addForTodayField: 'Что нужно сделать сегодня?',
    editTask: 'Изменить задачу',
    projectProgress: (done, total) => `${done}/${total}`,
  },

  tasks: {
    searchPlaceholder: 'Поиск задач…',
    addTask: '+ Задача',
    filter: { all: 'Все', today: 'Сегодня', overdue: 'Просрочено', week: 'Неделя' },
    allProjects: 'Все проекты',
    noneMatch: 'Нет подходящих задач. Записывайте через бота или добавьте через «+ Задача».',
    group: { todo: 'К выполнению', in_progress: 'В работе', blocked: 'Заблокировано', done: 'Готово' },
    newTask: 'Новая задача',
    addTaskSubmit: 'Добавить',
    deleteTaskPill: 'Удалить задачу',
    confirmDelete: 'Удалить эту задачу?',
    completeAria: 'Выполнить задачу',
    reopenAria: 'Вернуть в работу',
    quickWinTooltip: 'Быстрое дело — 10–15 минут',
  },

  taskSheet: {
    title: 'Название',
    titlePlaceholder: 'Что нужно сделать?',
    quickWin: 'Быстрое дело',
    notes: 'Заметки',
    notesPlaceholder: 'Детали, ссылки, контекст…',
    status: 'Статус',
    statusOptions: { todo: 'К выполнению', in_progress: 'В работе', blocked: 'Заблокировано', done: 'Готово' },
    priority: 'Приоритет',
    priorityOptions: { high: 'Высокий', medium: 'Средний', low: 'Низкий' },
    dueDate: 'Срок',
    project: 'Проект',
    noProject: 'Без проекта',
  },

  inbox: {
    view: { new: 'Новые', processed: 'Обработанные' },
    add: '+ Добавить',
    emptyNew: 'Входящие пусты — напишите боту, и сообщение появится здесь.',
    emptyProcessed: 'Пока ничего не обработано — преобразуйте пункт входящих, чтобы увидеть его здесь.',
    type: { note: 'Заметка', idea: 'Идея', task: 'Задача' },
    toTask: '→ Задача',
    toProject: '→ Проект',
    deleteAria: 'Удалить',
    delete: 'Удалить',
    confirmDelete: 'Удалить этот пункт входящих?',
    becameTask: 'стало задачей',
    becameProject: 'стало проектом',
    convertToTask: 'Преобразовать в задачу',
    createTask: 'Создать задачу',
    convertToProject: 'Преобразовать в проект',
    createProject: 'Создать проект',
    goal: 'Цель',
    goalPlaceholder: 'Как выглядит результат?',
    addToInbox: 'Добавить во входящие',
    whatsOnMind: 'О чём думаете?',
  },

  projects: {
    title: 'Проекты',
    add: '+ Проект',
    empty: 'Проектов пока нет — объедините связанные задачи одной целью.',
    status: { active: 'Активен', paused: 'На паузе', done: 'Готов', archived: 'В архиве' },
    tasksDone: (done, total) => `${done} из ${total} готово`,
    newProject: 'Новый проект',
    createProject: 'Создать проект',
    projectTitle: 'Название',
    goal: 'Цель',
    goalPlaceholder: 'Как выглядит результат?',
  },

  projectDetail: {
    back: '‹ Проекты',
    edit: 'Изменить',
    tasksHeader: (done, total) => `Задачи · ${done}/${total} готово`,
    addTask: '+ Задача',
    noTasksYet: 'Задач пока нет — добавьте первый шаг.',
    newTaskIn: (project) => `Новая задача в «${project}»`,
    editProject: 'Изменить проект',
    editTask: 'Изменить задачу',
    save: 'Сохранить',
    status: 'Статус',
    statusOptions: { active: 'Активен', paused: 'На паузе', done: 'Готов', archived: 'В архиве' },
    deleteProject: 'Удалить проект',
    confirmDeleteProject: 'Удалить проект? Его задачи сохранятся и открепятся.',
  },

  settings: {
    back: '‹ Главная',
    title: 'Настройки',
    homeScreen: 'Главный экран',
    reset: 'Сбросить',
    homeScreenHint:
      'Выберите, какие разделы показывать и в каком порядке. Пустые разделы всё равно скрыты.',
    showAria: (title) => `Показать «${title}»`,
    hideAria: (title) => `Скрыть «${title}»`,
    moveUpAria: (title) => `Переместить «${title}» вверх`,
    moveDownAria: (title) => `Переместить «${title}» вниз`,
    hidden: 'Скрыто',
    reminders: 'Напоминания',
    dailyDigest: 'Сводка дня',
    dailyDigestHint: 'Одно сообщение в день, только когда что-то запланировано',
    sendAt: 'Присылать в',
    timesIn: (tz) => `Время в часовом поясе ${tz}.`,
    language: 'Язык',
    languageAuto: 'Автоматически',
    languageAutoDetected: (name) => `Автоматически — ${name}`,
  },

  errors: {
    saveSetting: 'Не удалось сохранить настройку',
    saveChange: 'Не удалось сохранить изменение',
    createTask: 'Не удалось создать задачу',
    deleteTask: 'Не удалось удалить задачу',
    updateItem: 'Не удалось обновить пункт',
    deleteItem: 'Не удалось удалить пункт',
    convertItem: 'Не удалось преобразовать пункт',
    addItem: 'Не удалось добавить пункт',
    createProject: 'Не удалось создать проект',
    saveProject: 'Не удалось сохранить проект',
    deleteProject: 'Не удалось удалить проект',
  },

  time: {
    now: 'сейчас',
    minutes: (n) => `${n} мин`,
    hours: (n) => `${n} ч`,
    days: (n) => `${n} дн`,
  },

  dueChip: { today: 'Сегодня' },
};
