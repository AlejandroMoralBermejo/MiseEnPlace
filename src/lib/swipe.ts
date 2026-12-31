/** Deciding whether a touch gesture opens or closes the side menu. Pure, so it can be tested. */

/**
 * A swipe only opens the menu if it starts this close to the left edge. iOS Safari keeps the very
 * edge for "back" and Android gesture navigation does the same, and a page cannot override either:
 * the zone reaches far enough in for a thumb that lands just beside them.
 */
export const SWIPE_EDGE = 32;
/** Horizontal travel that counts on its own, however slow. */
const DISTANCE = 60;
/** A quick flick counts with less travel: at least this far, at this speed (px/ms). */
const FLICK_DISTANCE = 30;
const FLICK_VELOCITY = 0.5;
/** How much more horizontal than vertical the movement has to be. */
const DIRECTION_RATIO = 1.5;
/** Movement below this is a finger settling: its direction means nothing yet. */
const SLOP = 10;

export interface Swipe {
  startX: number;
  dx: number;
  dy: number;
  /** Milliseconds from touch to release. */
  duration: number;
}

/** True once a movement is clearly a vertical scroll: the gesture is then dropped for good. */
export const isScrolling = (dx: number, dy: number): boolean => Math.abs(dy) > SLOP && Math.abs(dy) > Math.abs(dx);

export function decideSwipe({ startX, dx, dy, duration }: Swipe, menuOpen: boolean): 'open' | 'close' | null {
  if (!menuOpen && startX > SWIPE_EDGE) return null;
  // Right opens, left closes.
  const travel = menuOpen ? -dx : dx;
  if (travel < Math.abs(dy) * DIRECTION_RATIO) return null;
  const flick = travel >= FLICK_DISTANCE && travel / Math.max(duration, 1) >= FLICK_VELOCITY;
  if (travel < DISTANCE && !flick) return null;
  return menuOpen ? 'close' : 'open';
}
