export function App() {
  const tg = window.Telegram?.WebApp;
  const insideTelegram = Boolean(tg?.initData);

  return (
    <main className="shell">
      <h1>📋 Planner</h1>
      <p>
        {insideTelegram
          ? 'Running inside Telegram. The real app arrives in Milestone 4.'
          : 'Skeleton is live. Open this through the Telegram bot once it exists.'}
      </p>
    </main>
  );
}
