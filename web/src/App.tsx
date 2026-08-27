import { useEffect, useState } from 'react';
import { QueryClient } from '@tanstack/react-query';
import { PersistQueryClientProvider } from '@tanstack/react-query-persist-client';
import { createSyncStoragePersister } from '@tanstack/query-sync-storage-persister';
import { HashRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { setSessionExpiredHandler } from './api/client';
import { usePrefetchTabs, useMe } from './api/hooks';
import { ToastHost } from './components/Toast';
import { Icon, type IconName } from './components/Icon';
import { HomeTab } from './features/home/HomeTab';
import { InboxTab } from './features/inbox/InboxTab';
import { TasksTab } from './features/tasks/TasksTab';
import { ProjectsTab } from './features/projects/ProjectsTab';
import { ProjectDetail } from './features/projects/ProjectDetail';
import { SettingsTab } from './features/settings/SettingsTab';
import { cacheScopeId, insideTelegram, haptics } from './lib/telegram';
import { I18nProvider, guessLocale, stringsFor, useT } from './i18n';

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
  buster: __BUILD_ID__,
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
  const t = useT();
  const inboxNew = me.data?.counts.inboxNew ?? 0;
  const tabs: Array<{ to: string; icon: IconName; label: string; badge: number }> = [
    { to: '/home', icon: 'home', label: t.tabs.home, badge: 0 },
    { to: '/inbox', icon: 'inbox', label: t.tabs.inbox, badge: inboxNew },
    { to: '/tasks', icon: 'check', label: t.tabs.tasks, badge: 0 },
    { to: '/projects', icon: 'folder', label: t.tabs.projects, badge: 0 },
  ];
  return (
    <nav
      className="flex shrink-0 border-t border-line bg-card"
      style={{ paddingBottom: 'env(safe-area-inset-bottom)' }}
    >
      {tabs.map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          onClick={() => haptics.tap()}
          className={({ isActive }) =>
            `relative flex flex-1 flex-col items-center gap-1 py-2 text-[11px] ${
              isActive ? 'font-semibold text-fg' : 'text-hint'
            }`
          }
        >
          <span className="relative leading-none">
            <Icon name={t.icon} size={22} />
            {t.badge > 0 && (
              <span className="absolute -right-2.5 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-fg px-1 text-[10px] font-bold text-bg">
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

// Pre-auth screens render outside the query provider, so they can't use the
// context hook — a best-effort guess from the Telegram/browser language.
const preAuth = stringsFor(guessLocale());

function SessionExpired() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center">
      <Icon name="alert" size={32} className="text-ink-4" />
      <p className="text-sm text-hint">{preAuth.shell.sessionExpired}</p>
    </div>
  );
}

function NotInTelegram() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 px-8 text-center">
      <Icon name="check" size={40} className="text-ink-4" />
      <h1 className="text-lg font-semibold">{preAuth.shell.plannerTitle}</h1>
      <p className="text-sm text-hint">{preAuth.shell.notInTelegram}</p>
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
            <Route path="/settings" element={<SettingsTab />} />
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
      <I18nProvider>
        <Shell />
      </I18nProvider>
    </PersistQueryClientProvider>
  );
}
