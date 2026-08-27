import { Icon } from './Icon';
import { useT } from '../i18n';

export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <div className="flex flex-col gap-2 p-4" aria-hidden>
      {Array.from({ length: rows }, (_, i) => (
        <div key={i} className="skeleton h-16 w-full" />
      ))}
    </div>
  );
}

export function EmptyState({ text }: { text: string }) {
  return (
    <div className="flex flex-col items-center gap-3 px-8 py-16 text-center">
      <span className="h-px w-8 bg-line" />
      <p className="text-sm text-hint">{text}</p>
    </div>
  );
}

type QueryLike = {
  isError: boolean;
  fetchStatus: 'fetching' | 'paused' | 'idle';
  data?: unknown;
};

/**
 * Which of the four list states to render.
 *
 * Data wins over a failed refresh: if we still hold rows — from this session or
 * from the persisted cache — showing them beats showing an error, because on a
 * phone a dropped request is normal and the last-known list is still useful.
 *
 * The `paused` check matters for the opposite case. When the device is offline
 * React Query pauses the fetch instead of failing it, so a query with no cached
 * data sits at `pending` forever; without this it would show a loading skeleton
 * that never resolves. Offline with nothing to show is an error state.
 */
export function listState(query: QueryLike): 'loading' | 'error' | 'ready' {
  if (query.data !== undefined) return 'ready';
  if (query.isError || query.fetchStatus === 'paused') return 'error';
  return 'loading';
}

/**
 * True when we're showing rows we currently can't refresh.
 *
 * Keys off `fetchStatus === 'paused'` — React Query's own offline signal —
 * rather than `isError`: once a query holds data its status stays `success`
 * even when the network is gone, so `isError` would never fire here. It flips
 * back to `fetching`/`idle` on reconnect, clearing the banner by itself.
 */
export function isStale(query: QueryLike): boolean {
  return query.fetchStatus === 'paused' && query.data !== undefined;
}

export function StaleBanner() {
  const t = useT();
  return (
    <p className="px-4 pb-2 text-center text-[11px] text-hint">{t.common.offline}</p>
  );
}

export function ErrorState({ onRetry }: { onRetry: () => void }) {
  const t = useT();
  return (
    <div className="flex flex-col items-center gap-3 px-8 py-16 text-center">
      <Icon name="alert" size={28} className="text-ink-4" />
      <p className="text-sm text-hint">{t.common.errorLoad}</p>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-lg bg-accent px-4 py-2 text-sm font-medium text-accent-fg"
      >
        {t.common.retry}
      </button>
    </div>
  );
}
