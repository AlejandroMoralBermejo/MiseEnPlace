import { useEffect, useEffectEvent } from 'react';

/** Opens a screen's "new" form when it was reached through a `?new=1` shortcut. */
export function useNewShortcut(open: () => void) {
  const onShortcut = useEffectEvent(open);
  useEffect(() => {
    if (!new URLSearchParams(window.location.search).has('new')) return;
    onShortcut();
    // Dropped from the address so a reload does not open the form again.
    window.history.replaceState(null, '', window.location.pathname);
  }, []);
}
