const LIMIT = 120;
const WINDOW_MS = 60_000;

// Per-isolate fixed-window counter. Not globally exact (each isolate counts
// separately), but the goal is cheap abuse insurance, not precise quotas.
const windows = new Map<string, { start: number; count: number }>();

export function rateLimitExceeded(key: string, now: number = Date.now()): boolean {
  const w = windows.get(key);
  if (!w || now - w.start >= WINDOW_MS) {
    windows.set(key, { start: now, count: 1 });
    if (windows.size > 10_000) windows.clear();
    return false;
  }
  w.count += 1;
  return w.count > LIMIT;
}
