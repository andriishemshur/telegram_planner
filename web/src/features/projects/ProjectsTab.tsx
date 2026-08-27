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
import { useT } from '../../i18n';
import type { ApiProject } from '@shared/types';

// Status reads through weight and tone: active is ink, the rest recede.
const STATUS_BADGE_CLS: Record<ApiProject['status'], string> = {
  active: 'bg-fg text-bg',
  paused: 'bg-surface text-ink-2',
  done: 'bg-surface text-hint line-through',
  archived: 'bg-surface text-hint',
};

export function ProjectsTab() {
  const t = useT();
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
        <h1 className="text-lg font-semibold">{t.projects.title}</h1>
        <button
          type="button"
          onClick={() => setAdding(true)}
          className="rounded-lg bg-accent px-3 py-2 text-sm font-semibold text-accent-fg"
        >
          {t.projects.add}
        </button>
      </div>

      {isStale(projects) && <StaleBanner />}

      <div className="min-h-0 flex-1 overflow-y-auto p-4 pt-2">
        {listState(projects) === 'loading' ? (
          <ListSkeleton rows={3} />
        ) : listState(projects) === 'error' ? (
          <ErrorState onRetry={() => void projects.refetch()} />
        ) : projects.data!.items.length === 0 ? (
          <EmptyState text={t.projects.empty} />
        ) : (
          <div className="flex flex-col gap-2">
            {projects.data!.items.map((p) => {
              const pct = p.progress.total === 0 ? 0 : Math.round((p.progress.done / p.progress.total) * 100);
              return (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => navigate(`/projects/${p.id}`)}
                  className="rounded-xl bg-card p-3 text-left shadow-sm ring-1 ring-line"
                >
                  <div className="mb-1 flex items-center justify-between gap-2">
                    <h3 className="min-w-0 flex-1 truncate text-[15px] font-medium">{p.title}</h3>
                    <span
                      className={`shrink-0 rounded px-1.5 py-0.5 text-[11px] font-medium ${STATUS_BADGE_CLS[p.status]}`}
                    >
                      {t.projects.status[p.status]}
                    </span>
                  </div>
                  {p.goal && <p className="mb-2 line-clamp-2 text-[13px] text-hint">{p.goal}</p>}
                  <div className="flex items-center gap-2">
                    <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-surface">
                      <div className="h-full rounded-full bg-accent" style={{ width: `${pct}%` }} />
                    </div>
                    <span className="shrink-0 text-[11px] text-hint">
                      {t.projects.tasksDone(p.progress.done, p.progress.total)}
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
          title={t.projects.newProject}
          onClose={() => setAdding(false)}
          action={{
            text: t.projects.createProject,
            enabled: title.trim().length > 0,
            busy: createProject.isPending,
            onClick: () =>
              createProject.mutate({ title: title.trim(), goal: goal.trim() ? goal.trim() : null }),
          }}
        >
          <Field label={t.projects.projectTitle}>
            <input
              className={inputClass}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={500}
              autoFocus
            />
          </Field>
          <Field label={t.projects.goal}>
            <textarea
              className={`${inputClass} min-h-20 resize-y`}
              value={goal}
              onChange={(e) => setGoal(e.target.value)}
              placeholder={t.projects.goalPlaceholder}
            />
          </Field>
        </Sheet>
      )}
    </div>
  );
}
