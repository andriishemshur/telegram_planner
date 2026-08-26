import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useCreateProject, useProjects } from '../../api/hooks';
import {
  EmptyState,
  ErrorState,
  ListSkeleton,
  StaleBanner,
  isStale,
  listState,
} from '../../components/States';
import { Field, Sheet, inputClass } from '../../components/Sheet';
import type { ApiProject } from '@shared/types';

// Status reads through weight and tone: active is ink, the rest recede.
const STATUS_BADGE: Record<ApiProject['status'], { label: string; cls: string }> = {
  active: { label: 'Active', cls: 'bg-fg text-bg' },
  paused: { label: 'Paused', cls: 'bg-surface text-ink-2' },
  done: { label: 'Done', cls: 'bg-surface text-hint line-through' },
  archived: { label: 'Archived', cls: 'bg-surface text-hint' },
};

export function ProjectsTab() {
  const projects = useProjects();
  const navigate = useNavigate();
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState('');
  const [goal, setGoal] = useState('');
  const createProject = useCreateProject(() => {
    setAdding(false);
    setTitle('');
    setGoal('');
  });

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between p-4 pb-2">
        <h1 className="text-lg font-semibold">Projects</h1>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-fg"
        >
          + Project
        </button>
      </div>

      {isStale(projects) && <StaleBanner />}

      <div className="min-h-0 flex-1 overflow-y-auto p-4 pt-2">
        {listState(projects) === 'loading' ? (
          <ListSkeleton rows={3} />
        ) : listState(projects) === 'error' ? (
          <ErrorState onRetry={() => void projects.refetch()} />
        ) : projects.data!.items.length === 0 ? (
          <EmptyState text="No projects yet — group related tasks under one goal." />
        ) : (
          <div className="flex flex-col gap-2">
            {projects.data!.items.map((p) => {
              const pct = p.progress.total === 0 ? 0 : Math.round((p.progress.done / p.progress.total) * 100);
              const badge = STATUS_BADGE[p.status];
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => navigate(`/projects/${p.id}`)}
                  className="rounded-xl bg-card p-3 text-left shadow-sm ring-1 ring-surface"
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <h3 className="min-w-0 flex-1 truncate text-[15px] font-medium">{p.title}</h3>
                    <span className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium ${badge.cls}`}>
                      {badge.label}
                    </span>
                  </div>
                  {p.goal && <p className="mb-2 line-clamp-2 text-[13px] text-hint">{p.goal}</p>}
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface">
                      <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="shrink-0 text-[11px] text-hint">
                      {p.progress.done}/{p.progress.total} tasks done
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        )}
      </div>

      {adding && (
        <Sheet
          title="New project"
          onClose={() => setAdding(false)}
          action={{
            text: 'Create project',
            enabled: title.trim().length > 0,
            busy: createProject.isPending,
            onClick: () =>
              createProject.mutate({ title: title.trim(), goal: goal.trim() ? goal.trim() : null }),
          }}
        >
          <Field label="Title">
            <input
              className={inputClass}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={500}
              autoFocus
            />
          </Field>
          <Field label="Goal">
            <textarea
              className={`${inputClass} min-h-20 resize-y`}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder="What does done look like?"
            />
          </Field>
        </Sheet>
      )}
    </div>
  );
}
