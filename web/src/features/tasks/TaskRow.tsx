import type { ApiTask } from '@shared/types';
import { DueChip, priorityDot, todayStr } from '../../components/Chips';
import { Icon } from '../../components/Icon';
import { usePatchTask } from '../../api/hooks';
import { useT } from '../../i18n';

export function TaskRow(props: {
  task: ApiTask;
  projectTitle?: string;
  onOpen: (task: ApiTask) => void;
}) {
  const { task } = props;
  const t = useT();
  const patchTask = usePatchTask();
  const done = task.status === 'done';

  return (
    <div className="flex items-center gap-3 border-b border-line px-4 py-3 last:border-b-0">
      <button
        type="button"
        aria-label={done ? t.tasks.reopenAria : t.tasks.completeAria}
        onClick={() =>
          patchTask.mutate({ id: task.id, patch: { status: done ? 'todo' : 'done' } })
        }
        className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 text-xs ${
          done ? 'border-fg bg-fg text-bg' : 'border-hint/50 text-transparent'
        }`}
      >
        <Icon name="check" size={13} strokeWidth={3} />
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
              className="flex items-center rounded bg-surface px-1 py-0.5 text-ink-2"
              title={t.tasks.quickWinTooltip}
            >
              <Icon name="bolt" size={11} />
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
