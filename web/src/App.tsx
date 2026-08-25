import { useEffect, useState } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { HashRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { setSessionExpiredHandler } from './api/client';
import { useMe } from './api/hooks';
import { ToastHost } from './components/Toast';
import { InboxTab } from './features/inbox/InboxTab';
import { TasksTab } from './features/tasks/TasksTab';
import { ProjectsTab } from './features/projects/ProjectsTab';
import { ProjectDetail } from './features/projects/ProjectDetail';
import { insideTelegram, haptics } from './lib/telegram';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: { retry: 1, staleTime: 15_000, refetchOnWindowFocus: false },
  },
});

function TabBar() {
  const me = useMe();
  const inboxNew = me.data?.counts.inboxNew ?? 0;
  const tabs = [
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

export function App() {
  const [expired, setExpired] = useState(false);

  useEffect(() => {
    setSessionExpiredHandler(() => setExpired(true));
  }, []);

  if (!insideTelegram) return <NotInTelegram />;
  if (expired) return <SessionExpired />;

  return (
    <QueryClientProvider client={queryClient}>
      <HashRouter>
        <div className="flex h-full flex-col">
          <main className="min-h-0 flex-1">
            <Routes>
              <Route path="/" element={<Navigate to="/inbox" replace />} />
              <Route path="/inbox" element={<InboxTab />} />
              <Route path="/tasks" element={<TasksTab />} />
              <Route path="/projects" element={<ProjectsTab />} />
              <Route path="/projects/:id" element={<ProjectDetail />} />
              <Route path="*" element={<Navigate to="/inbox" replace />} />
            </Routes>
          </main>
          <TabBar />
        </div>
        <ToastHost />
      </HashRouter>
    </QueryClientProvider>
  );
}
