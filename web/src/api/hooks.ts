import { useEffect } from 'react';
import {
  useMutation,
  useQuery,
  useQueryClient,
  type QueryKey,
} from '@tanstack/react-query';
import type {
  ApiHome,
  HomeSectionId,
  ApiInboxItem,
  ApiList,
  ApiMe,
  ApiProject,
  ApiTask,
  InboxType,
} from '@shared/types';
import type { Locale } from '@shared/i18n';
import { DEFAULT_HOME_LAYOUT } from '@shared/home';
import { api, ApiRequestError } from './client';
import { haptics } from '../lib/telegram';
import { toast } from '../components/Toast';
import { useT } from '../i18n';

/**
 * The server now sends a specific, actionable reason for 4xx failures
 * ("Title is required" rather than a generic "validation failed") — see
 * summarizeIssues() in src/api/helpers.ts. Show that verbatim instead of a
 * fixed string, so "why didn't this save?" has an actual answer. 5xx/network
 * failures don't carry anything the user can act on, so those keep the
 * generic per-mutation fallback text instead of an internal-sounding message.
 */
function friendlyMessage(err: unknown, fallback: string): string {
  if (err instanceof ApiRequestError && err.status >= 400 && err.status < 500) {
    return err.message;
  }
  return fallback;
}

export type ProjectWithProgress = ApiProject & {
  progress: { done: number; total: number };
};

// ---- queries ---------------------------------------------------------------

export function useMe() {
  return useQuery({ queryKey: ['me'], queryFn: () => api<ApiMe>('/api/me') });
}

/**
 * Fill in anything a payload is missing. Cached responses can outlive the code
 * that produced them, and a screen that renders half a dashboard beats one that
 * throws on `undefined.length`.
 */
function normalizeHome(h: Partial<ApiHome> | undefined): ApiHome {
  return {
    overdue: h?.overdue ?? [],
    dueToday: h?.dueToday ?? [],
    quickWins: h?.quickWins ?? [],
    highPriority: h?.highPriority ?? [],
    noDate: h?.noDate ?? [],
    projects: h?.projects ?? [],
    streak: h?.streak ?? { days: 0, completedToday: false },
    counts: h?.counts ?? { inboxNew: 0, tasksTodo: 0, tasksOverdue: 0, projectsActive: 0 },
    today: h?.today ?? new Intl.DateTimeFormat('en-CA').format(new Date()),
    layout: h?.layout ?? DEFAULT_HOME_LAYOUT,
  };
}

export function useHome() {
  return useQuery({
    queryKey: ['home'],
    queryFn: async () => normalizeHome(await api<ApiHome>('/api/home')),
    select: normalizeHome,
  });
}

export type MePatch = Partial<{
  timezone: string;
  remindersEnabled: boolean;
  reminderHour: number;
  homeLayout: HomeSectionId[] | null;
  locale: Locale | null;
}>;

/**
 * Settings changes are optimistic on `me` and also refresh `home`, since the
 * layout lives on the user but drives the dashboard.
 */
export function usePatchMe() {
  const qc = useQueryClient();
  const t = useT();
  return useMutation({
    mutationFn: (patch: MePatch) => api<{ user: ApiMe['user'] }>('/api/me', { method: 'PATCH', body: patch }),
    onMutate: async (patch) => {
      await qc.cancelQueries({ queryKey: ['me'] });
      const prev = qc.getQueryData<ApiMe>(['me']);
      if (prev) {
        // Picking a concrete language should switch the UI immediately, not
        // after the refetch — resolvedLocale drives i18n, and for an explicit
        // choice it just is that choice. (Back to "auto" needs the server.)
        const resolved = patch.locale ?? undefined;
        qc.setQueryData(['me'], {
          ...prev,
          user: {
            ...prev.user,
            ...patch,
            ...(resolved ? { resolvedLocale: resolved } : {}),
          },
        });
      }
      haptics.tap();
      return { prev };
    },
    onError: (err, _v, ctx) => {
      if (ctx?.prev) qc.setQueryData(['me'], ctx.prev);
      haptics.error();
      toast(friendlyMessage(err, t.errors.saveSetting));
    },
    onSettled: () => {
      void qc.invalidateQueries({ queryKey: ['me'] });
      void qc.invalidateQueries({ queryKey: ['home'] });
    },
  });
}

export function useInbox(status: 'new' | 'processed') {
  return useQuery({
    queryKey: ['inbox', status],
    queryFn: () => api<ApiList<ApiInboxItem>>(`/api/inbox?status=${status}&limit=200`),
  });
}

export type TaskFilters = {
  projectId?: string;
  due?: 'today' | 'overdue' | 'week';
  q?: string;
};

export function useTasks(filters: TaskFilters) {
  const params = new URLSearchParams({ limit: '200' });
  if (filters.projectId) params.set('projectId', filters.projectId);
  if (filters.due) params.set('due', filters.due);
  if (filters.q) params.set('q', filters.q);
  return useQuery({
    queryKey: ['tasks', filters],
    queryFn: () => api<ApiList<ApiTask>>(`/api/tasks?${params}`),
  });
}

export function useProjects() {
  return useQuery({
    queryKey: ['projects'],
    queryFn: () => api<ApiList<ProjectWithProgress>>('/api/projects'),
  });
}

/**
 * Warm the other tabs' lists once, shortly after boot. They're small, the user
 * almost certainly visits them, and it turns tab switches into instant paints
 * instead of skeletons. Deliberately deferred so it never competes with the
 * first screen's own fetch.
 */
export function usePrefetchTabs(): void {
  const qc = useQueryClient();
  useEffect(() => {
    const timer = setTimeout(() => {
      void qc.prefetchQuery({
        queryKey: ['home'],
        queryFn: async () => normalizeHome(await api<ApiHome>('/api/home')),
      });
      void qc.prefetchQuery({
        queryKey: ['inbox', 'new'],
        queryFn: () => api<ApiList<ApiInboxItem>>('/api/inbox?status=new&limit=200'),
      });
      void qc.prefetchQuery({
        queryKey: ['tasks', {}],
        queryFn: () => api<ApiList<ApiTask>>('/api/tasks?limit=200'),
      });
      void qc.prefetchQuery({
        queryKey: ['projects'],
        queryFn: () => api<ApiList<ProjectWithProgress>>('/api/projects'),
      });
    }, 300);
    return () => clearTimeout(timer);
  }, [qc]);
}

export function useProject(id: string) {
  return useQuery({
    queryKey: ['project', id],
    queryFn: () => api<{ project: ApiProject; tasks: ApiTask[] }>(`/api/projects/${id}`),
  });
}

// ---- optimistic mutation helper -------------------------------------------

/**
 * Applies `patch` to every matching cached list immediately, rolls back and
 * toasts on failure, and re-syncs affected keys on settle.
 */
function useOptimistic<TVars>(opts: {
  mutationFn: (vars: TVars) => Promise<unknown>;
  patch: (vars: TVars, qc: ReturnType<typeof useQueryClient>) => void;
  invalidate: QueryKey[];
  errorText: string;
  haptic?: 'tap' | 'success';
  onDone?: () => void;
}) {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: opts.mutationFn,
    onMutate: async (vars) => {
      await qc.cancelQueries();
      const snapshot = qc.getQueriesData({ type: 'active' });
      opts.patch(vars, qc);
      haptics[opts.haptic ?? 'tap']();
      return { snapshot };
    },
    onError: (err, _vars, ctx) => {
      for (const [key, data] of ctx?.snapshot ?? []) qc.setQueryData(key, data);
      haptics.error();
      toast(friendlyMessage(err, opts.errorText));
    },
    onSuccess: () => opts.onDone?.(),
    onSettled: () => {
      for (const key of opts.invalidate) void qc.invalidateQueries({ queryKey: key });
    },
  });
}

function patchList<T extends { id: string }>(
  qc: ReturnType<typeof useQueryClient>,
  keyPrefix: string,
  fn: (items: T[]) => T[],
): void {
  for (const [key, data] of qc.getQueriesData<{ items: T[] }>({ queryKey: [keyPrefix] })) {
    if (data) qc.setQueryData(key, { ...data, items: fn(data.items) });
  }
}

/** Every task-bearing list on the dashboard. */
const HOME_TASK_SECTIONS = [
  'overdue',
  'dueToday',
  'quickWins',
  'highPriority',
  'noDate',
] as const;

/**
 * The dashboard holds tasks in several named sections rather than one list, so
 * optimistic edits have to reach into each of them. Completing a task from Home
 * should feel as immediate as completing it from the Tasks tab.
 */
function mapHomeSections(
  qc: ReturnType<typeof useQueryClient>,
  fn: (list: ApiTask[]) => ApiTask[],
): void {
  const home = qc.getQueryData<ApiHome>(['home']);
  if (!home) return;
  const next = { ...home };
  for (const key of HOME_TASK_SECTIONS) next[key] = fn(home[key] ?? []);
  qc.setQueryData(['home'], next);
}

function patchHome(
  qc: ReturnType<typeof useQueryClient>,
  apply: (t: ApiTask) => ApiTask,
): void {
  mapHomeSections(qc, (list) => list.map(apply));
}

function removeFromHome(qc: ReturnType<typeof useQueryClient>, id: string): void {
  mapHomeSections(qc, (list) => list.filter((t) => t.id !== id));
}

// ---- task mutations --------------------------------------------------------

export type TaskPatch = Partial<{
  title: string;
  notes: string | null;
  status: ApiTask['status'];
  priority: ApiTask['priority'];
  quick: boolean;
  dueDate: string | null;
  projectId: string | null;
}>;

export function usePatchTask() {
  const t = useT();
  return useOptimistic<{ id: string; patch: TaskPatch }>({
    mutationFn: ({ id, patch }) => api(`/api/tasks/${id}`, { method: 'PATCH', body: patch }),
    patch: ({ id, patch }, qc) => {
      const apply = (t: ApiTask): ApiTask =>
        t.id === id
          ? {
              ...t,
              ...patch,
              completedAt:
                patch.status === undefined
                  ? t.completedAt
                  : patch.status === 'done'
                    ? new Date().toISOString()
                    : null,
            }
          : t;
      patchList<ApiTask>(qc, 'tasks', (items) => items.map(apply));
      for (const [key, data] of qc.getQueriesData<{ project: ApiProject; tasks: ApiTask[] }>({ queryKey: ['project'] })) {
        if (data) qc.setQueryData(key, { ...data, tasks: data.tasks.map(apply) });
      }
      patchHome(qc, apply);
    },
    invalidate: [['tasks'], ['project'], ['projects'], ['me'], ['home']],
    errorText: t.errors.saveChange,
    haptic: 'tap',
  });
}

export function useCreateTask(onDone?: () => void) {
  const qc = useQueryClient();
  const t = useT();
  return useMutation({
    mutationFn: (body: TaskPatch & { title: string }) =>
      api<{ task: ApiTask }>('/api/tasks', { method: 'POST', body }),
    onSuccess: () => {
      haptics.success();
      onDone?.();
      for (const key of [['tasks'], ['project'], ['projects'], ['me'], ['home']]) {
        void qc.invalidateQueries({ queryKey: key });
      }
    },
    onError: (err) => {
      haptics.error();
      toast(friendlyMessage(err, t.errors.createTask));
    },
  });
}

export function useDeleteTask() {
  const t = useT();
  return useOptimistic<{ id: string }>({
    mutationFn: ({ id }) => api(`/api/tasks/${id}`, { method: 'DELETE' }),
    patch: ({ id }, qc) => {
      patchList<ApiTask>(qc, 'tasks', (items) => items.filter((t) => t.id !== id));
      for (const [key, data] of qc.getQueriesData<{ project: ApiProject; tasks: ApiTask[] }>({ queryKey: ['project'] })) {
        if (data) qc.setQueryData(key, { ...data, tasks: data.tasks.filter((t) => t.id !== id) });
      }
      removeFromHome(qc, id);
    },
    invalidate: [['tasks'], ['project'], ['projects'], ['me'], ['home']],
    errorText: t.errors.deleteTask,
  });
}

// ---- inbox mutations -------------------------------------------------------

export function usePatchInbox() {
  const t = useT();
  return useOptimistic<{ id: string; patch: { title?: string; body?: string | null; type?: InboxType } }>({
    mutationFn: ({ id, patch }) => api(`/api/inbox/${id}`, { method: 'PATCH', body: patch }),
    patch: ({ id, patch }, qc) => {
      patchList<ApiInboxItem>(qc, 'inbox', (items) =>
        items.map((i) => (i.id === id ? { ...i, ...patch } : i)),
      );
    },
    invalidate: [['inbox']],
    errorText: t.errors.updateItem,
  });
}

export function useDeleteInbox() {
  const t = useT();
  return useOptimistic<{ id: string }>({
    mutationFn: ({ id }) => api(`/api/inbox/${id}`, { method: 'DELETE' }),
    patch: ({ id }, qc) => {
      patchList<ApiInboxItem>(qc, 'inbox', (items) => items.filter((i) => i.id !== id));
    },
    invalidate: [['inbox'], ['me']],
    errorText: t.errors.deleteItem,
  });
}

export type ConvertBody =
  | {
      target: 'task';
      title?: string;
      notes?: string | null;
      priority?: ApiTask['priority'];
      quick?: boolean;
      dueDate?: string | null;
      projectId?: string;
    }
  | { target: 'project'; title?: string; goal?: string | null; dueDate?: string | null };

export function useConvertInbox(onDone?: () => void) {
  const qc = useQueryClient();
  const t = useT();
  return useMutation({
    mutationFn: ({ id, body }: { id: string; body: ConvertBody }) =>
      api(`/api/inbox/${id}/convert`, { method: 'POST', body }),
    onSuccess: () => {
      haptics.success();
      onDone?.();
      for (const key of [['inbox'], ['tasks'], ['projects'], ['project'], ['me'], ['home']]) {
        void qc.invalidateQueries({ queryKey: key });
      }
    },
    onError: (err) => {
      haptics.error();
      toast(friendlyMessage(err, t.errors.convertItem));
    },
  });
}

export function useCreateInbox(onDone?: () => void) {
  const qc = useQueryClient();
  const t = useT();
  return useMutation({
    mutationFn: (body: { title: string; body?: string | null }) =>
      api('/api/inbox', { method: 'POST', body }),
    onSuccess: () => {
      haptics.success();
      onDone?.();
      void qc.invalidateQueries({ queryKey: ['inbox'] });
      void qc.invalidateQueries({ queryKey: ['me'] });
    },
    onError: (err) => {
      haptics.error();
      toast(friendlyMessage(err, t.errors.addItem));
    },
  });
}

// ---- project mutations -----------------------------------------------------

export type ProjectPatch = Partial<{
  title: string;
  goal: string | null;
  status: ApiProject['status'];
  dueDate: string | null;
  notes: string | null;
}>;

export function useCreateProject(onDone?: () => void) {
  const qc = useQueryClient();
  const t = useT();
  return useMutation({
    mutationFn: (body: ProjectPatch & { title: string }) =>
      api<{ project: ApiProject }>('/api/projects', { method: 'POST', body }),
    onSuccess: () => {
      haptics.success();
      onDone?.();
      void qc.invalidateQueries({ queryKey: ['projects'] });
      void qc.invalidateQueries({ queryKey: ['me'] });
    },
    onError: (err) => {
      haptics.error();
      toast(friendlyMessage(err, t.errors.createProject));
    },
  });
}

export function usePatchProject() {
  const t = useT();
  return useOptimistic<{ id: string; patch: ProjectPatch }>({
    mutationFn: ({ id, patch }) => api(`/api/projects/${id}`, { method: 'PATCH', body: patch }),
    patch: ({ id, patch }, qc) => {
      patchList<ProjectWithProgress>(qc, 'projects', (items) =>
        items.map((p) => (p.id === id ? { ...p, ...patch } : p)),
      );
      const detail = qc.getQueryData<{ project: ApiProject; tasks: ApiTask[] }>(['project', id]);
      if (detail) {
        qc.setQueryData(['project', id], { ...detail, project: { ...detail.project, ...patch } });
      }
    },
    invalidate: [['projects'], ['project'], ['me']],
    errorText: t.errors.saveProject,
  });
}

export function useDeleteProject() {
  const t = useT();
  return useOptimistic<{ id: string }>({
    mutationFn: ({ id }) => api(`/api/projects/${id}`, { method: 'DELETE' }),
    patch: ({ id }, qc) => {
      patchList<ProjectWithProgress>(qc, 'projects', (items) => items.filter((p) => p.id !== id));
    },
    invalidate: [['projects'], ['tasks'], ['me'], ['home']],
    errorText: t.errors.deleteProject,
  });
}
