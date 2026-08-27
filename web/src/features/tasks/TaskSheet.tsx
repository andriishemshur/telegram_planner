import { useState } from 'react';
import type { ApiTask } from '@shared/types';
import { Field, Sheet, inputClass } from '../../components/Sheet';
import { Segmented } from '../../components/Chips';
import { Icon } from '../../components/Icon';
import { useProjects } from '../../api/hooks';
import { useT } from '../../i18n';

export type TaskFormValue = {
  title: string;
  notes: string;
  status: ApiTask['status'];
  priority: ApiTask['priority'];
  quick: boolean;
  dueDate: string;
  projectId: string;
};

export function TaskSheet(props: {
  title: string;
  submitText: string;
  initial: Partial<TaskFormValue>;
  showStatus?: boolean;
  lockProject?: boolean;
  busy: boolean;
  onSubmit: (v: TaskFormValue) => void;
  onClose: () => void;
}) {
  const [v, setV] = useState<TaskFormValue>({
    title: props.initial.title ?? '',
    notes: props.initial.notes ?? '',
    status: props.initial.status ?? 'todo',
    priority: props.initial.priority ?? 'medium',
    quick: props.initial.quick ?? false,
    dueDate: props.initial.dueDate ?? '',
    projectId: props.initial.projectId ?? '',
  });
  const projects = useProjects();
  const t = useT();
  const set = <K extends keyof TaskFormValue>(k: K, val: TaskFormValue[K]) =>
    setV((s) => ({ ...s, [k]: val }));

  return (
    <Sheet
      title={props.title}
      onClose={props.onClose}
      action={{
        text: props.submitText,
        enabled: v.title.trim().length > 0,
        busy: props.busy,
        onClick: () => props.onSubmit(v),
      }}
    >
      <Field label={t.taskSheet.title}>
        <input
          className={inputClass}
          value={v.title}
          onChange={(e) => set('title', e.target.value)}
          placeholder={t.taskSheet.titlePlaceholder}
          maxLength={500}
          autoFocus
        />
      </Field>

      {/* Sits directly under the title on purpose: the title autofocuses, so the
          keyboard covers everything further down and anything below the fold is
          effectively invisible. This was why the flag went unused entirely. */}
      <button
        type="button"
        onClick={() => set('quick', !v.quick)}
        aria-pressed={v.quick}
        className={`mb-3 inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-[13px] font-medium ${
          v.quick ? 'bg-accent text-accent-fg' : 'bg-surface text-hint'
        }`}
      >
        <Icon name="bolt" size={13} />
        <span>{t.taskSheet.quickWin}</span>
      </button>

      <Field label={t.taskSheet.notes}>
        <textarea
          className={`${inputClass} min-h-20 resize-y`}
          value={v.notes}
          onChange={(e) => set('notes', e.target.value)}
          placeholder={t.taskSheet.notesPlaceholder}
        />
      </Field>
      {props.showStatus && (
        <Field label={t.taskSheet.status}>
          <Segmented
            value={v.status}
            onChange={(s) => set('status', s)}
            options={[
              { value: 'todo', label: t.taskSheet.statusOptions.todo },
              { value: 'in_progress', label: t.taskSheet.statusOptions.in_progress },
              { value: 'blocked', label: t.taskSheet.statusOptions.blocked },
              { value: 'done', label: t.taskSheet.statusOptions.done },
            ]}
          />
        </Field>
      )}
      <Field label={t.taskSheet.priority}>
        <Segmented
          value={v.priority}
          onChange={(p) => set('priority', p)}
          options={[
            { value: 'high', label: t.taskSheet.priorityOptions.high },
            { value: 'medium', label: t.taskSheet.priorityOptions.medium },
            { value: 'low', label: t.taskSheet.priorityOptions.low },
          ]}
        />
      </Field>
      <Field label={t.taskSheet.dueDate}>
        <input
          type="date"
          className={inputClass}
          value={v.dueDate}
          onChange={(e) => set('dueDate', e.target.value)}
        />
      </Field>
      {!props.lockProject && (
        <Field label={t.taskSheet.project}>
          <select
            className={inputClass}
            value={v.projectId}
            onChange={(e) => set('projectId', e.target.value)}
          >
            <option value="">{t.taskSheet.noProject}</option>
            {(projects.data?.items ?? [])
              .filter((p) => p.status === 'active' || p.id === v.projectId)
              .map((p) => (
                <option key={p.id} value={p.id}>
                  {p.title}
                </option>
              ))}
          </select>
        </Field>
      )}
    </Sheet>
  );
}
