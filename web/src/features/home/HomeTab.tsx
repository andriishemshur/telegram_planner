import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { ApiTask } from '@shared/types';
import { useCreateTask, useHome, usePatchTask } from '../../api/hooks';
import {
  ErrorState,
  ListSkeleton,
  StaleBanner,
  isStale,
  listState,
} from '../../components/States';
import { Field, Sheet, inputClass } from '../../components/Sheet';
import { TaskRow } from '../tasks/TaskRow';
import { TaskSheet, type TaskFormValue } from '../tasks/TaskSheet';

function greeting(hour: number): string {
  if (hour < 5) return 'Still up';
  if (hour < 12) return 'Good morning';
  if (hour < 18) return 'Good afternoon';
  return 'Good evening';
}

function Section(props: {
  title: string;
  accent?: string;
  tasks: ApiTask[];
  onOpen: (t: ApiTask) => void;
}) {
  if (props.tasks.length === 0) return null;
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

  const { overdue, dueToday, quickWins, counts, today } = home.data!;
  const nothingToShow =
    overdue.length === 0 && dueToday.length === 0 && quickWins.length === 0;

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
          <h1 className="text-lg font-semibold">
            {greeting(new Date().getHours())}
            {counts.tasksOverdue > 0 || dueToday.length > 0 ? '' : ' 👋'}
          </h1>
          <p className="text-[13px] text-hint">
            {nothingToShow
              ? 'Nothing needs you right now.'
              : [
                  overdue.length > 0 ? `${overdue.length} overdue` : null,
                  dueToday.length > 0 ? `${dueToday.length} due today` : null,
                  quickWins.length > 0 ? `${quickWins.length} quick` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setQuickAdd(true)}
          className="shrink-0 rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-fg"
        >
          + Today
        </button>
      </header>

      {isStale(home) && <StaleBanner />}

      <div className="min-h-0 flex-1 overflow-y-auto pb-4">
        {nothingToShow ? (
          <div className="flex flex-col items-center gap-2 px-8 py-16 text-center">
            <div className="text-3xl">🌤</div>
            <p className="text-sm text-hint">
              Nothing overdue, nothing due today. Enjoy it — or pick something from Tasks.
            </p>
          </div>
        ) : (
          <>
            <Section
              title="🔴 Overdue"
              accent="text-danger"
              tasks={overdue}
              onOpen={setEditing}
            />
            <Section title="📅 Due today" tasks={dueToday} onOpen={setEditing} />
            <Section
              title="⚡ Quick wins — 10–15 min"
              tasks={quickWins}
              onOpen={setEditing}
            />
          </>
        )}

        {counts.inboxNew > 0 && (
          <button
            type="button"
            onClick={() => navigate('/inbox')}
            className="mx-4 mt-2 flex w-[calc(100%-2rem)] items-center gap-2 rounded-xl bg-surface px-3 py-3 text-left"
          >
            <span className="text-lg">📥</span>
            <span className="flex-1 text-[15px]">
              {counts.inboxNew} new in your inbox
            </span>
            <span className="text-hint">›</span>
          </button>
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
