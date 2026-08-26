import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ApiHome, ApiTask } from '@shared/types';
import { useCreateTask, useHome, usePatchTask } from '../../api/hooks';
import {
  ErrorState,
  ListSkeleton,
  StaleBanner,
  isStale,
  listState,
} from '../../components/States';
import { Field, Sheet, inputClass } from '../../components/Sheet';
import { Icon } from '../../components/Icon';
import { TaskRow } from '../tasks/TaskRow';
import { TaskSheet, type TaskFormValue } from '../tasks/TaskSheet';
import { SECTIONS, tasksFor } from './sections';
import type { HomeSectionId } from '@shared/types';

function greeting(hour: number): string {
  if (hour < 5) return 'Still up';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

/**
 * The streak lives in the header rather than as a section of its own: it's a
 * status, not a list, and at the bottom of a long scroll nobody would ever see
 * it — which defeats the point of a motivator.
 */
function StreakChip({ streak }: { streak: ApiHome['streak'] }) {
  if (streak.days === 0) return null;
  return (
    <span
      className={`flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[12px] font-semibold ${
        streak.completedToday ? 'bg-fg text-bg' : 'bg-surface text-hint'
      }`}
      title={
        streak.completedToday
          ? `${streak.days}-day streak — today counted`
          : `${streak.days}-day streak — nothing done today yet`
      }
    >
      <Icon name="flame" size={12} />
      {streak.days}
    </span>
  );
}

function TaskSection(props: {
  title: string;
  accent?: string;
  tasks: ApiTask[];
  onOpen: (t: ApiTask) => void;
}) {
  return (
    <section className="mb-4">
      <h2
        className={`px-4 py-2 text-xs font-semibold uppercase tracking-wide ${
          props.accent ?? 'text-hint'
        }`}
      >
        {props.title} · {props.tasks.length}
      </h2>
      <div className="bg-card">
        {props.tasks.map((t) => (
          <TaskRow key={t.id} task={t} onOpen={props.onOpen} />
        ))}
      </div>
    </section>
  );
}

function ProjectsSection({
  home,
  onOpen,
}: {
  home: ApiHome;
  onOpen: (id: string) => void;
}) {
  return (
    <section className="mb-4">
      <h2 className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-hint">
        {SECTIONS.projects.title} · {home.projects.length}
      </h2>
      <div className="flex flex-col gap-2 px-4">
        {home.projects.map((p) => {
          const pct =
            p.progress.total === 0
              ? 0
              : Math.round((p.progress.done / p.progress.total) * 100);
          return (
            <button
              key={p.id}
              type="button"
              onClick={() => onOpen(p.id)}
              className="rounded-xl bg-card p-3 text-left shadow-sm ring-1 ring-surface"
            >
              <h3 className="mb-2 truncate text-[15px] font-medium">{p.title}</h3>
              <div className="flex items-center gap-2">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface">
                  <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
                </div>
                <span className="shrink-0 text-[11px] text-hint">
                  {p.progress.done}/{p.progress.total}
                </span>
              </div>
            </button>
          );
        })}
      </div>
    </section>
  );
}

export function HomeTab() {
  const home = useHome();
  const navigate = useNavigate();
  const patchTask = usePatchTask();
  const [editing, setEditing] = useState<ApiTask | null>(null);
  const [quickAdd, setQuickAdd] = useState(false);
  const [quickTitle, setQuickTitle] = useState('');
  const createTask = useCreateTask(() => {
    setQuickAdd(false);
    setQuickTitle('');
  });

  if (listState(home) === 'loading') return <ListSkeleton rows={4} />;
  if (listState(home) === 'error') {
    return <ErrorState onRetry={() => void home.refetch()} />;
  }

  const data = home.data!;
  const { counts, today, streak } = data;
  const layout: HomeSectionId[] = data.layout;
  const visible = layout.filter((id) => SECTIONS[id] && !SECTIONS[id].isEmpty(data));
  const nothingToShow = visible.length === 0;

  const summary = [
    data.overdue.length > 0 ? `${data.overdue.length} overdue` : null,
    data.dueToday.length > 0 ? `${data.dueToday.length} due today` : null,
    data.noDate.length > 0 ? `${data.noDate.length} undated` : null,
  ].filter(Boolean);

  const submitEdit = (v: TaskFormValue) => {
    if (!editing) return;
    patchTask.mutate({
      id: editing.id,
      patch: {
        title: v.title.trim(),
        notes: v.notes.trim() ? v.notes.trim() : null,
        status: v.status,
        priority: v.priority,
        quick: v.quick,
        dueDate: v.dueDate || null,
        projectId: v.projectId || null,
      },
    });
    setEditing(null);
  };

  return (
    <div className="flex h-full flex-col">
      <header className="flex items-start justify-between gap-2 px-4 pb-1 pt-4">
        <div className="min-w-0">
          <h1 className="flex items-center gap-2 text-lg font-semibold">
            <span className="truncate">
              {greeting(new Date().getHours())}
            </span>
            <StreakChip streak={streak} />
          </h1>
          <p className="text-[13px] text-hint">
            {nothingToShow ? 'Nothing needs you right now.' : summary.join(' · ')}
          </p>
        </div>
        <span className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setQuickAdd(true)}
            className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-fg"
          >
            + Today
          </button>
          <button
            type="button"
            aria-label="Settings"
            onClick={() => navigate('/settings')}
            className="flex items-center rounded-lg bg-surface px-2.5 py-2 text-ink-2"
          >
            <Icon name="settings" size={16} />
          </button>
        </span>
      </header>

      {isStale(home) && <StaleBanner />}

      <div className="min-h-0 flex-1 overflow-y-auto pb-4">
        {nothingToShow ? (
          <div className="flex flex-col items-center gap-2 px-8 py-16 text-center">
            <span className="h-px w-8 bg-line" />
            <p className="text-sm text-hint">
              {layout.length === 0
                ? 'Every section is switched off — turn some back on in Settings.'
                : 'Nothing on your plate. Add something with + Today, or capture a thought by messaging the bot.'}
            </p>
          </div>
        ) : (
          visible.map((id) => {
            if (id === 'projects') {
              return (
                <ProjectsSection
                  key={id}
                  home={data}
                  onOpen={(pid) => navigate(`/projects/${pid}`)}
                />
              );
            }
            if (id === 'inbox') {
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => navigate('/inbox')}
                  className="mx-4 mb-4 flex w-[calc(100%-2rem)] items-center gap-2 rounded-xl bg-surface px-3 py-3 text-left"
                >
                  <Icon name="inbox" size={18} className="shrink-0 text-ink-2" />
                  <span className="flex-1 text-[15px]">
                    {counts.inboxNew} new in your inbox
                  </span>
                  <Icon name="chevron" size={16} className="shrink-0 text-hint" />
                </button>
              );
            }
            const def = SECTIONS[id];
            return (
              <TaskSection
                key={id}
                title={def.title}
                accent={def.accent}
                tasks={tasksFor(data, id)}
                onOpen={setEditing}
              />
            );
          })
        )}
      </div>

      {quickAdd && (
        <Sheet
          title="Add for today"
          onClose={() => setQuickAdd(false)}
          action={{
            text: 'Add',
            enabled: quickTitle.trim().length > 0,
            busy: createTask.isPending,
            onClick: () => createTask.mutate({ title: quickTitle.trim(), dueDate: today }),
          }}
        >
          <Field label="What do you need to do today?">
            <input
              className={inputClass}
              value={quickTitle}
              onChange={(e) => setQuickTitle(e.target.value)}
              maxLength={500}
              autoFocus
            />
          </Field>
        </Sheet>
      )}

      {editing && (
        <TaskSheet
          title="Edit task"
          submitText="Save"
          showStatus
          busy={false}
          initial={{
            title: editing.title,
            notes: editing.notes ?? '',
            status: editing.status,
            priority: editing.priority,
            quick: editing.quick,
            dueDate: editing.dueDate ?? '',
            projectId: editing.projectId ?? '',
          }}
          onSubmit={submitEdit}
          onClose={() => setEditing(null)}
        />
      )}
    </div>
  );
}
