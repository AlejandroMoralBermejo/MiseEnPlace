import { useEffect } from 'react';
import { decideSwipe, isScrolling } from './swipe';

/** Anything here handles horizontal dragging itself: scrollers, text fields and sliders. */
function ownsHorizontalDrag(target: EventTarget | null): boolean {
  for (let node = target instanceof Element ? target : null; node; node = node.parentElement) {
    if (node.matches('input, textarea, select, [contenteditable="true"]')) return true;
    if (node.scrollWidth > node.clientWidth && /auto|scroll/.test(getComputedStyle(node).overflowX)) return true;
  }
  return false;
}

/**
 * Opens the side menu with a swipe from the left edge and closes it with a swipe to the left.
 * Touch events only, so a mouse never triggers it; listeners are passive and never block scrolling.
 * `menuId` is the drawer: any other modal on screen disables the gesture.
 */
export function useMenuSwipe({
  menuId,
  menuOpen,
  openMenu,
  closeMenu,
}: {
  menuId: string;
  menuOpen: boolean;
  openMenu: () => void;
  closeMenu: () => void;
}) {
  useEffect(() => {
    let start: { x: number; y: number; time: number } | null = null;

    const onStart = (event: TouchEvent) => {
      start = null;
      // The sidebar replaces the drawer from the desktop breakpoint up.
      if (event.touches.length !== 1 || window.matchMedia('(min-width: 1024px)').matches) return;
      if (document.querySelector(`[aria-modal="true"]:not(#${menuId})`)) return;
      if (ownsHorizontalDrag(event.target)) return;
      const touch = event.touches[0];
      start = { x: touch.clientX, y: touch.clientY, time: event.timeStamp };
    };
    const onMove = (event: TouchEvent) => {
      if (!start) return;
      const touch = event.touches[0];
      if (event.touches.length !== 1 || isScrolling(touch.clientX - start.x, touch.clientY - start.y)) start = null;
    };
    const onEnd = (event: TouchEvent) => {
      if (!start) return;
      const touch = event.changedTouches[0];
      const action = decideSwipe(
        { startX: start.x, dx: touch.clientX - start.x, dy: touch.clientY - start.y, duration: event.timeStamp - start.time },
        menuOpen
      );
      start = null;
      if (action === 'open') openMenu();
      if (action === 'close') closeMenu();
    };
    const onCancel = () => {
      start = null;
    };

    const passive = { passive: true };
    document.addEventListener('touchstart', onStart, passive);
    document.addEventListener('touchmove', onMove, passive);
    document.addEventListener('touchend', onEnd, passive);
    document.addEventListener('touchcancel', onCancel, passive);
    return () => {
      document.removeEventListener('touchstart', onStart);
      document.removeEventListener('touchmove', onMove);
      document.removeEventListener('touchend', onEnd);
      document.removeEventListener('touchcancel', onCancel);
    };
  }, [menuId, menuOpen, openMenu, closeMenu]);
}
