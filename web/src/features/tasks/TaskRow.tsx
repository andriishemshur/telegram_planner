import type { ApiTask } from '@shared/types';
import { DueChip, priorityDot, todayStr } from '../../components/Chips';
import { usePatchTask } from '../../api/hooks';

export function TaskRow(props: {
  task: ApiTask;
  projectTitle?: string;
  onOpen: (task: ApiTask) => void;
}) {
  const { task } = props;
  const patchTask = usePatchTask();
  const done = task.status === 'done';

  return (
    <div className="flex items-center gap-3 border-b border-surface px-4 py-3 last:border-b-0">
      <button
        type="button"
        aria-label={done ? 'Reopen task' : 'Complete task'}
        onClick={() =>
          patchTask.mutate({ id: task.id, patch: { status: done ? 'todo' : 'done' } })
        }
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-xs ${
          done ? 'border-ok bg-ok text-white' : 'border-hint/50 text-transparent'
        }`}
      >
        ✓
      </button>
      <button
        type="button"
        className="flex min-w-0 flex-1 flex-col items-start gap-1 text-left"
        onClick={() => props.onOpen(task)}
      >
        <span className={`w-full truncate text-[15px] ${done ? 'text-hint line-through' : ''}`}>
          {task.title}
        </span>
        <span className="flex items-center gap-1.5">
          <span className={`h-2 w-2 rounded-full ${priorityDot[task.priority]}`} />
          {task.quick && (
            <span
              className="rounded bg-accent/15 px-1.5 py-0.5 text-[11px] font-medium text-accent"
              title="Quick win — 10–15 minutes"
            >
              ⚡
            </span>
          )}
          <DueChip dueDate={task.dueDate} today={todayStr()} />
          {props.projectTitle && (
            <span className="max-w-32 truncate rounded bg-surface px-1.5 py-0.5 text-[11px] text-hint">
              {props.projectTitle}
            </span>
          )}
        </span>
      </button>
    </div>
  );
}
