import { useSyncExternalStore } from 'react';

// Tailwind's `lg`: where the sidebar appears.
const QUERY = '(min-width: 64rem)';

function subscribe(listener: () => void) {
  const media = window.matchMedia(QUERY);
  media.addEventListener('change', listener);
  return () => media.removeEventListener('change', listener);
}

/** For layouts that need different content, not just different styles. */
export function useIsDesktop(): boolean {
  return useSyncExternalStore(subscribe, () => window.matchMedia(QUERY).matches, () => false);
}
