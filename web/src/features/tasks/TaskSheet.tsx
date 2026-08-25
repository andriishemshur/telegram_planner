import { useState } from 'react';
import type { ApiTask } from '@shared/types';
import { Field, Sheet, inputClass } from '../../components/Sheet';
import { Segmented } from '../../components/Chips';
import { useProjects } from '../../api/hooks';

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
      <Field label="Title">
        <input
          className={inputClass}
          value={v.title}
          onChange={(e) => set('title', e.target.value)}
          placeholder="What needs doing?"
          maxLength={500}
          autoFocus
        />
      </Field>
      <Field label="Notes">
        <textarea
          className={`${inputClass} min-h-20 resize-y`}
          value={v.notes}
          onChange={(e) => set('notes', e.target.value)}
          placeholder="Details, links, context…"
        />
      </Field>
      {props.showStatus && (
        <Field label="Status">
          <Segmented
            value={v.status}
            onChange={(s) => set('status', s)}
            options={[
              { value: 'todo', label: 'To do' },
              { value: 'in_progress', label: 'Doing' },
              { value: 'blocked', label: 'Blocked' },
              { value: 'done', label: 'Done' },
            ]}
          />
        </Field>
      )}
      <Field label="Priority">
        <Segmented
          value={v.priority}
          onChange={(p) => set('priority', p)}
          options={[
            { value: 'high', label: '🔴 High' },
            { value: 'medium', label: '🟡 Medium' },
            { value: 'low', label: '⚪ Low' },
          ]}
        />
      </Field>
      <button
        type="button"
        onClick={() => set('quick', !v.quick)}
        aria-pressed={v.quick}
        className={`mb-3 flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left ${
          v.quick ? 'bg-accent/10' : 'bg-surface'
        }`}
      >
        <span className="text-lg">⚡</span>
        <span className="flex-1">
          <span className={`block text-[15px] ${v.quick ? 'text-accent' : ''}`}>Quick win</span>
          <span className="block text-[12px] text-hint">Doable in 10–15 minutes</span>
        </span>
        <span
          className={`flex h-6 w-6 items-center justify-center rounded-full border-2 text-xs ${
            v.quick ? 'border-accent bg-accent text-accent-fg' : 'border-hint/50 text-transparent'
          }`}
        >
          ✓
        </span>
      </button>

      <Field label="Due date">
        <input
          type="date"
          className={inputClass}
          value={v.dueDate}
          onChange={(e) => set('dueDate', e.target.value)}
        />
      </Field>
      {!props.lockProject && (
        <Field label="Project">
          <select
            className={inputClass}
            value={v.projectId}
            onChange={(e) => set('projectId', e.target.value)}
          >
            <option value="">No project</option>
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
