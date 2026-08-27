import { useCallback, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import type { ApiProject, ApiTask } from '@shared/types';
import {
  useCreateTask,
  useDeleteProject,
  usePatchProject,
  usePatchTask,
  useProject,
} from '../../api/hooks';
import { ErrorState, ListSkeleton, listState } from '../../components/States';
import { Field, Sheet, inputClass } from '../../components/Sheet';
import { Segmented } from '../../components/Chips';
import { confirmDialog, useBackButton } from '../../lib/telegram';
import { useT } from '../../i18n';
import { TaskRow } from '../tasks/TaskRow';
import { TaskSheet, type TaskFormValue } from '../tasks/TaskSheet';

export function ProjectDetail() {
  const t = useT();
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const goBack = useCallback(() => navigate('/projects'), [navigate]);
  useBackButton(goBack);

  const query = useProject(id);
  const [sheet, setSheet] = useState<'edit' | { task: ApiTask } | 'new-task' | null>(null);
  const patchProject = usePatchProject();
  const deleteProject = useDeleteProject();
  const createTask = useCreateTask(() => setSheet(null));
  const patchTask = usePatchTask();

  const [editTitle, setEditTitle] = useState('');
  const [editGoal, setEditGoal] = useState('');
  const [editStatus, setEditStatus] = useState<ApiProject['status']>('active');

  if (listState(query) === 'loading') return <ListSkeleton rows={4} />;
  if (listState(query) === 'error') return <ErrorState onRetry={() => void query.refetch()} />;
  const { project, tasks } = query.data!;

  const open = tasks.filter((t) => t.status !== 'done');
  const done = tasks.filter((t) => t.status === 'done');

  const submitTask = (v: TaskFormValue) => {
    createTask.mutate({
      title: v.title.trim(),
      notes: v.notes.trim() ? v.notes.trim() : null,
      priority: v.priority,
      quick: v.quick,
      dueDate: v.dueDate || null,
      projectId: project.id,
    });
  };

  return (
    <div className="flex h-full flex-col">
      <div className="p-4 pb-2">
        <div className="mb-1 flex items-center gap-2">
          <button type="button" onClick={goBack} className="text-sm text-link">
            {t.projectDetail.back}
          </button>
        </div>
        <div className="flex items-start justify-between gap-2">
          <h1 className="min-w-0 flex-1 text-lg font-semibold">{project.title}</h1>
          <button
            type="button"
            className="shrink-0 rounded-lg bg-surface px-3 py-1.5 text-sm"
            onClick={() => {
              setEditTitle(project.title);
              setEditGoal(project.goal ?? '');
              setEditStatus(project.status);
              setSheet('edit');
            }}
          >
            {t.projectDetail.edit}
          </button>
        </div>
        {project.goal && <p className="mt-1 text-[13px] text-hint">{project.goal}</p>}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto pb-4">
        <div className="flex items-center justify-between px-4 py-2">
          <span className="text-xs font-semibold uppercase tracking-wide text-hint">
            {t.projectDetail.tasksHeader(done.length, tasks.length)}
          </span>
          <button
            type="button"
            className="rounded-lg bg-accent px-3 py-1.5 text-sm font-semibold text-accent-fg"
            onClick={() => setSheet('new-task')}
          >
            {t.projectDetail.addTask}
          </button>
        </div>
        {tasks.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-hint">{t.projectDetail.noTasksYet}</p>
        ) : (
          <>
            {open.map((t) => (
              <TaskRow key={t.id} task={t} onOpen={(task) => setSheet({ task })} />
            ))}
            {done.map((t) => (
              <TaskRow key={t.id} task={t} onOpen={(task) => setSheet({ task })} />
            ))}
          </>
        )}
      </div>

      {sheet === 'new-task' && (
        <TaskSheet
          title={t.projectDetail.newTaskIn(project.title)}
          submitText={t.tasks.addTaskSubmit}
          lockProject
          busy={createTask.isPending}
          initial={{}}
          onSubmit={submitTask}
          onClose={() => setSheet(null)}
        />
      )}

      {typeof sheet === 'object' && sheet !== null && 'task' in sheet && (
        <TaskSheet
          title={t.projectDetail.editTask}
          submitText={t.projectDetail.save}
          showStatus
          busy={false}
          initial={{
            title: sheet.task.title,
            notes: sheet.task.notes ?? '',
            status: sheet.task.status,
            priority: sheet.task.priority,
            quick: sheet.task.quick,
            dueDate: sheet.task.dueDate ?? '',
            projectId: sheet.task.projectId ?? '',
          }}
          onSubmit={(v) => {
            patchTask.mutate({
              id: sheet.task.id,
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
            setSheet(null);
          }}
          onClose={() => setSheet(null)}
        />
      )}

      {sheet === 'edit' && (
        <Sheet
          title={t.projectDetail.editProject}
          onClose={() => setSheet(null)}
          action={{
            text: t.projectDetail.save,
            enabled: editTitle.trim().length > 0,
            onClick: () => {
              patchProject.mutate({
                id: project.id,
                patch: {
                  title: editTitle.trim(),
                  goal: editGoal.trim() ? editGoal.trim() : null,
                  status: editStatus,
                },
              });
              setSheet(null);
            },
          }}
        >
          <Field label={t.projects.projectTitle}>
            <input
              className={inputClass}
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              maxLength={500}
            />
          </Field>
          <Field label={t.inbox.goal}>
            <textarea
              className={`${inputClass} min-h-20 resize-y`}
              value={editGoal}
              onChange={(e) => setEditGoal(e.target.value)}
            />
          </Field>
          <Field label={t.projectDetail.status}>
            <Segmented
              value={editStatus}
              onChange={setEditStatus}
              options={[
                { value: 'active', label: t.projectDetail.statusOptions.active },
                { value: 'paused', label: t.projectDetail.statusOptions.paused },
                { value: 'done', label: t.projectDetail.statusOptions.done },
                { value: 'archived', label: t.projectDetail.statusOptions.archived },
              ]}
            />
          </Field>
          <button
            type="button"
            className="mt-2 w-full rounded-xl border border-line py-2.5 text-sm font-semibold text-ink-2"
            onClick={() => {
              void confirmDialog(t.projectDetail.confirmDeleteProject).then((ok) => {
                if (ok) {
                  deleteProject.mutate({ id: project.id });
                  setSheet(null);
                  goBack();
                }
              });
            }}
          >
            {t.projectDetail.deleteProject}
          </button>
        </Sheet>
      )}
    </div>
  );
}
