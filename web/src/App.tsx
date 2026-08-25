import { useEffect, useState } from 'react';
import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { HashRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { setSessionExpiredHandler } from './api/client';
import { usePrefetchTabs, useMe } from './api/hooks';
import { ToastHost } from './components/Toast';
import { HomeTab } from './features/home/HomeTab';
import { InboxTab } from './features/inbox/InboxTab';
import { TasksTab } from './features/tasks/TasksTab';
import { ProjectsTab } from './features/projects/ProjectsTab';
import { ProjectDetail } from './features/projects/ProjectDetail';
import { cacheScopeId, insideTelegram, haptics } from './lib/telegram';

const CACHE_MAX_AGE = 24 * 60 * 60 * 1000;

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 15_000,
      refetchOnWindowFocus: false,
      // Cached data is rehydrated from localStorage on open, so it must outlive
      // the session for the app to paint content instead of skeletons.
      gcTime: CACHE_MAX_AGE,
    },
  },
});

/**
 * Persisting the cache is what makes the app open showing your last-known data
 * instead of loading skeletons. Scoped per Telegram user so two accounts on one
 * device never see each other's rows, and busted by app version so a deploy that
 * changes response shapes can't rehydrate stale ones.
 */
const persister = createSyncStoragePersister({
  storage: window.localStorage,
  key: `planner-cache-${cacheScopeId}`,
});

const persistOptions = {
  persister,
  maxAge: CACHE_MAX_AGE,
  buster: __APP_VERSION__,
  dehydrateOptions: {
    // Only successful results are worth keeping. Without this, one failed
    // refetch on a bad connection overwrites good cached data with an error
    // state, and the next cold open has nothing to show.
    shouldDehydrateQuery: (query: { state: { status: string } }) =>
      query.state.status === 'success',
  },
};

function TabBar() {
  const me = useMe();
  const inboxNew = me.data?.counts.inboxNew ?? 0;
  const tabs = [
    { to: '/home', icon: '🏠', label: 'Home', badge: 0 },
    { to: '/inbox', icon: '📥', label: 'Inbox', badge: inboxNew },
    { to: '/tasks', icon: '☑️', label: 'Tasks', badge: 0 },
    { to: '/projects', icon: '📁', label: 'Projects', badge: 0 },
  ];
  return (
    <nav
      className="flex shrink-0 border-t border-surface bg-card"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {tabs.map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          onClick={() => haptics.tap()}
          className={({ isActive }) =>
            `relative flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-medium ${
              isActive ? 'text-accent' : 'text-hint'
            }`
          }
        >
          <span className="relative text-lg leading-none">
            {t.icon}
            {t.badge > 0 && (
              <span className="absolute -right-2.5 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-danger px-1 text-[10px] font-bold text-white">
                {t.badge > 99 ? '99+' : t.badge}
              </span>
            )}
          </span>
          {t.label}
        </NavLink>
      ))}
    </nav>
  );
}

function SessionExpired() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center">
      <div className="text-3xl">⏰</div>
      <p className="text-sm text-hint">Session expired — close and reopen the app.</p>
    </div>
  );
}

function NotInTelegram() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center">
      <div className="text-4xl">📋</div>
      <h1 className="text-lg font-semibold">Planner</h1>
      <p className="text-sm text-hint">
        This app lives inside Telegram. Open it from your planner bot's menu button.
      </p>
    </div>
  );
}

if (import.meta.env.DEV) {
  // Lets the dev harness inspect cache state from the console.
  (window as unknown as { qc: QueryClient }).qc = queryClient;
}

function Shell() {
  usePrefetchTabs();
  return (
    <HashRouter>
      <div className="flex h-full flex-col">
        <main className="min-h-0 flex-1">
          <Routes>
            <Route path="/" element={<Navigate to="/home" replace />} />
            <Route path="/home" element={<HomeTab />} />
            <Route path="/inbox" element={<InboxTab />} />
            <Route path="/tasks" element={<TasksTab />} />
            <Route path="/projects" element={<ProjectsTab />} />
            <Route path="/projects/:id" element={<ProjectDetail />} />
            <Route path="*" element={<Navigate to="/home" replace />} />
          </Routes>
        </main>
        <TabBar />
      </div>
      <ToastHost />
    </HashRouter>
  );
}

export function App() {
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    setSessionExpiredHandler(() => setExpired(true));
  }, []);

  if (!insideTelegram) return <NotInTelegram />;
  if (expired) return <SessionExpired />;

  return (
    <PersistQueryClientProvider client={queryClient} persistOptions={persistOptions}>
      <Shell />
    </PersistQueryClientProvider>
  );
}
