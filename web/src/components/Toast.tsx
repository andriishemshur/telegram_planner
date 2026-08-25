import { useEffect, useState } from 'react';

type ToastMsg = { id: number; text: string };
let push: ((text: string) => void) | null = null;

export function toast(text: string): void {
  push?.(text);
}

export function ToastHost() {
  const [toasts, setToasts] = useState<ToastMsg[]>([]);

  useEffect(() => {
    let nextId = 1;
    push = (text) => {
      const id = nextId++;
      setToasts((t) => [...t, { id, text }]);
      setTimeout(() => setToasts((t) => t.filter((m) => m.id !== id)), 3000);
    };
    return () => {
      push = null;
    };
  }, []);

  if (toasts.length === 0) return null;
  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-20 z-50 flex flex-col items-center gap-2 px-4">
      {toasts.map((t) => (
        <div
          key={t.id}
          className="toast-enter rounded-xl bg-fg/85 px-4 py-2 text-sm text-bg shadow-lg"
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}
