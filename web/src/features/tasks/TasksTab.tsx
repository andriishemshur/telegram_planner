import { useMemo, useState } from 'react';
import type { ApiTask } from '@shared/types';
import {
  useCreateTask,
  useDeleteTask,
  usePatchTask,
  useProjects,
  useTasks,
  type TaskFilters,
} from '../../api/hooks';
import {
  EmptyState,
  ErrorState,
  ListSkeleton,
  StaleBanner,
  isStale,
  listState,
} from '../../components/States';
import { Segmented } from '../../components/Chips';
import { confirmDialog } from '../../lib/telegram';
import { useT } from '../../i18n';
import { TaskRow } from './TaskRow';
import { TaskSheet, type TaskFormValue } from './TaskSheet';

const GROUP_STATUSES: ApiTask['status'][] = ['todo', 'in_progress', 'blocked', 'done'];

type DueFilter = 'all' | 'today' | 'overdue' | 'week';

export function TasksTab() {
  const t = useT();
  const [due, setDue] = useState<DueFilter>('all');
  const [projectId, setProjectId] = useState('');
  const [q, setQ] = useState('');
  const [showDone, setShowDone] = useState(false);
  const [sheet, setSheet] = useState<{ mode: 'create' } | { mode: 'edit'; task: ApiTask } | null>(null);

  const filters: TaskFilters = useMemo(
    () => ({
      ...(due !== 'all' ? { due } : {}),
      ...(projectId ? { projectId } : {}),
      ...(q.trim() ? { q: q.trim() } : {}),
    }),
    [due, projectId, q],
  );

  const tasks = useTasks(filters);
  const projects = useProjects();
  const projectTitles = useMemo(() => {
    const map = new Map<string, string>();
    for (const p of projects.data?.items ?? []) map.set(p.id, p.title);
    return map;
  }, [projects.data]);

  const createTask = useCreateTask(() => setSheet(null));
  const patchTask = usePatchTask();
  const deleteTask = useDeleteTask();

  const grouped = useMemo(() => {
    const items = tasks.data?.items ?? [];
    return GROUP_STATUSES.map((status) => ({
      status,
      label: t.tasks.group[status],
      items: items.filter((task) => task.status === status),
    }));
  }, [tasks.data, t]);

  const submit = (v: TaskFormValue) => {
    const body = {
      title: v.title.trim(),
      notes: v.notes.trim() ? v.notes.trim() : null,
      priority: v.priority,
      quick: v.quick,
      dueDate: v.dueDate || null,
      projectId: v.projectId || null,
    };
    if (sheet?.mode === 'edit') {
      patchTask.mutate({ id: sheet.task.id, patch: { ...body, status: v.status } });
      setSheet(null);
    } else {
      createTask.mutate(body);
    }
  };

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-col gap-2 p-4 pb-2">
        <div className="flex items-center gap-2">
          <input
            className="min-w-0 flex-1 rounded-lg bg-surface px-3 py-2 text-sm outline-none placeholder:text-hint"
            placeholder={t.tasks.searchPlaceholder}
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
          <button
            type="button"
            onClick={() => setSheet({ mode: 'create' })}
            className="shrink-0 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-fg"
          >
            {t.tasks.addTask}
          </button>
        </div>
        <Segmented
          value={due}
          onChange={setDue}
          options={[
            { value: 'all', label: t.tasks.filter.all },
            { value: 'today', label: t.tasks.filter.today },
            { value: 'overdue', label: t.tasks.filter.overdue },
            { value: 'week', label: t.tasks.filter.week },
          ]}
        />
        {(projects.data?.items.length ?? 0) > 0 && (
          <select
            className="w-full rounded-lg bg-surface px-3 py-2 text-sm outline-none"
            value={projectId}
            onChange={(e) => setProjectId(e.target.value)}
          >
            <option value="">{t.tasks.allProjects}</option>
            {projects.data!.items.map((p) => (
              <option key={p.id} value={p.id}>
                {p.title}
              </option>
            ))}
          </select>
        )}
      </div>

      {isStale(tasks) && <StaleBanner />}

      <div className="min-h-0 flex-1 overflow-y-auto pb-4">
        {listState(tasks) === 'loading' ? (
          <ListSkeleton />
        ) : listState(tasks) === 'error' ? (
          <ErrorState onRetry={() => void tasks.refetch()} />
        ) : tasks.data!.items.length === 0 ? (
          <EmptyState text={t.tasks.noneMatch} />
        ) : (
          grouped.map((g) => {
            if (g.items.length === 0) return null;
            const collapsed = g.status === 'done' && !showDone;
            return (
              <section key={g.status} className="mb-2">
                <button
                  type="button"
                  className="flex w-full items-center justify-between px-4 py-2 text-xs font-semibold uppercase tracking-wide text-hint"
                  onClick={() => g.status === 'done' && setShowDone((s) => !s)}
                >
                  <span>
                    {g.label} · {g.items.length}
                  </span>
                  {g.status === 'done' && <span>{collapsed ? '▸' : '▾'}</span>}
                </button>
                {!collapsed &&
                  g.items.map((t) => (
                    <TaskRow
                      key={t.id}
                      task={t}
                      projectTitle={t.projectId ? projectTitles.get(t.projectId) : undefined}
                      onOpen={(task) => setSheet({ mode: 'edit', task })}
                    />
                  ))}
              </section>
            );
          })
        )}
      </div>

      {sheet && (
        <TaskSheet
          title={sheet.mode === 'edit' ? t.home.editTask : t.tasks.newTask}
          submitText={sheet.mode === 'edit' ? t.common.save : t.tasks.addTaskSubmit}
          showStatus={sheet.mode === 'edit'}
          busy={createTask.isPending}
          initial={
            sheet.mode === 'edit'
              ? {
                  title: sheet.task.title,
                  notes: sheet.task.notes ?? '',
                  status: sheet.task.status,
                  priority: sheet.task.priority,
                  quick: sheet.task.quick,
                  dueDate: sheet.task.dueDate ?? '',
                  projectId: sheet.task.projectId ?? '',
                }
              : { projectId }
          }
          onSubmit={submit}
          onClose={() => setSheet(null)}
        />
      )}

      {sheet?.mode === 'edit' && (
        <div className="fixed bottom-24 left-1/2 z-50 -translate-x-1/2">
          <button
            type="button"
            className="rounded-lg bg-fg px-4 py-2 text-xs font-semibold text-bg shadow-lg"
            onClick={() => {
              void confirmDialog(t.tasks.confirmDelete).then((ok) => {
                if (ok) {
                  deleteTask.mutate({ id: sheet.task.id });
                  setSheet(null);
                }
              });
            }}
          >
            {t.tasks.deleteTaskPill}
          </button>
        </div>
      )}
    </div>
  );
}
