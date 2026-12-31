import { useEffect } from 'react';

// Overlays stack (a confirmation over a form): the page unlocks when the last one closes.
let locks = 0;

/** Keeps the page behind an overlay from scrolling while the caller is mounted. */
export function useScrollLock() {
  useEffect(() => {
    if (locks++ === 0) document.body.style.overflow = 'hidden';
    return () => {
      if (--locks === 0) document.body.style.overflow = '';
    };
  }, []);
}
