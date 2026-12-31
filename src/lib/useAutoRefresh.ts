import { useEffect } from 'react';

const INTERVAL_MS = 20_000;
// Coming back to a tab fires both visibilitychange and focus: one reload is enough.
const DEDUPE_MS = 1_000;

export function startAutoRefresh(
  load: () => void,
  doc: EventTarget & { visibilityState: string },
  win: EventTarget,
): () => void {
  let lastRun = -Infinity;
  const refresh = () => {
    if (doc.visibilityState !== 'visible' || Date.now() - lastRun < DEDUPE_MS) return;
    lastRun = Date.now();
    load();
  };

  const timer = setInterval(refresh, INTERVAL_MS);
  doc.addEventListener('visibilitychange', refresh);
  win.addEventListener('focus', refresh);

  return () => {
    clearInterval(timer);
    doc.removeEventListener('visibilitychange', refresh);
    win.removeEventListener('focus', refresh);
  };
}

// Keeps a screen in step with changes made by the rest of the household.
export function useAutoRefresh(load: () => void) {
  useEffect(() => startAutoRefresh(load, document, window), [load]);
}
