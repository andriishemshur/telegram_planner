import type { ApiTask } from '@shared/types';

export function Segmented<T extends string>(props: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex gap-1 overflow-x-auto rounded-lg bg-surface p-1">
      {props.options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => props.onChange(o.value)}
          className={`shrink-0 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${
            props.value === o.value ? 'bg-card text-fg shadow-sm' : 'text-hint'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export const priorityDot: Record<ApiTask['priority'], string> = {
  high: 'bg-danger',
  medium: 'bg-warn',
  low: 'bg-hint',
};

export function DueChip({ dueDate, today }: { dueDate: string | null; today: string }) {
  if (!dueDate) return null;
  const overdue = dueDate < today;
  const label = dueDate === today ? 'Today' : dueDate;
  return (
    <span
      className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
        overdue ? 'bg-danger/15 text-danger' : 'bg-surface text-hint'
      }`}
    >
      {overdue ? `⚠ ${dueDate}` : label}
    </span>
  );
}

export function todayStr(): string {
  return new Intl.DateTimeFormat('en-CA').format(new Date());
}

export function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return 'now';
  if (mins < 60) return `${mins}m`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(iso).toLocaleDateString();
}
