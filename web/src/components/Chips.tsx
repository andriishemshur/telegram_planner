import type { ApiTask } from '@shared/types';
import type { Locale } from '@shared/i18n';
import { formatShortDate } from '../i18n';
import { useT } from '../i18n';
import type { Strings } from '../i18n/types';

export function Segmented<T extends string>(props: {
  options: Array<{ value: T; label: string }>;
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div className="flex gap-1 overflow-x-auto rounded-lg border border-line bg-surface p-1">
      {props.options.map((o) => (
        <button
          key={o.value}
          type="button"
          onClick={() => props.onChange(o.value)}
          className={`shrink-0 rounded-md px-3 py-1.5 text-[13px] font-medium transition-colors ${
            props.value === o.value ? 'bg-accent text-accent-fg shadow-sm' : 'text-hint'
          }`}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

/**
 * Priority without colour: solid ink → mid grey → hollow ring. Three steps that
 * stay distinguishable in both themes, and for colour-blind users, because the
 * difference is fill and tone rather than hue.
 */
export const priorityDot: Record<ApiTask['priority'], string> = {
  high: 'bg-fg',
  medium: 'bg-ink-4',
  low: 'border border-hint/60 bg-transparent',
};

export function DueChip({ dueDate, today }: { dueDate: string | null; today: string }) {
  const t = useT();
  if (!dueDate) return null;
  const overdue = dueDate < today;
  const label = dueDate === today ? t.dueChip.today : dueDate;
  // Overdue inverts to solid ink — in a grayscale palette the loudest available
  // signal is maximum contrast, not a hue.
  return (
    <span
      className={`rounded px-1.5 py-0.5 text-[11px] font-medium ${
        overdue ? 'bg-fg text-bg' : 'bg-surface text-hint'
      }`}
    >
      {overdue ? dueDate : label}
    </span>
  );
}

export function todayStr(): string {
  return new Intl.DateTimeFormat('en-CA').format(new Date());
}

export function relativeTime(iso: string, t: Strings, locale: Locale): string {
  const diff = Date.now() - new Date(iso).getTime();
  const mins = Math.floor(diff / 60_000);
  if (mins < 1) return t.time.now;
  if (mins < 60) return t.time.minutes(mins);
  const hours = Math.floor(mins / 60);
  if (hours < 24) return t.time.hours(hours);
  const days = Math.floor(hours / 24);
  if (days < 7) return t.time.days(days);
  return formatShortDate(iso, locale);
}
