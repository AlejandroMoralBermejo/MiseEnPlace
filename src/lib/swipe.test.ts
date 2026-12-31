import { describe, expect, it } from 'vitest';
import { decideSwipe, isScrolling, SWIPE_EDGE, type Swipe } from './swipe';

const swipe = (changes: Partial<Swipe>): Swipe => ({ startX: 10, dx: 100, dy: 0, duration: 300, ...changes });

describe('decideSwipe', () => {
  it('opens with a rightward swipe from the edge zone only', () => {
    expect(decideSwipe(swipe({}), false)).toBe('open');
    expect(decideSwipe(swipe({ startX: SWIPE_EDGE }), false)).toBe('open');
    expect(decideSwipe(swipe({ startX: SWIPE_EDGE + 1 }), false)).toBeNull();
    expect(decideSwipe(swipe({ dx: -100 }), false)).toBeNull();
  });

  it('closes with a leftward swipe from anywhere', () => {
    expect(decideSwipe(swipe({ startX: 300, dx: -100 }), true)).toBe('close');
    expect(decideSwipe(swipe({ startX: 300, dx: 100 }), true)).toBeNull();
  });

  it('needs a mostly horizontal movement', () => {
    expect(decideSwipe(swipe({ dy: 66 }), false)).toBe('open');
    expect(decideSwipe(swipe({ dy: -70 }), false)).toBeNull();
    expect(decideSwipe(swipe({ startX: 300, dx: -100, dy: 80 }), true)).toBeNull();
  });

  it('accepts a shorter travel only when it is a flick', () => {
    expect(decideSwipe(swipe({ dx: 40, duration: 60 }), false)).toBe('open');
    expect(decideSwipe(swipe({ dx: 40, duration: 300 }), false)).toBeNull();
    expect(decideSwipe(swipe({ dx: 20, duration: 10 }), false)).toBeNull();
    expect(decideSwipe(swipe({ dx: 60, duration: 2000 }), false)).toBe('open');
  });
});

describe('isScrolling', () => {
  it('ignores the first pixels and then spots a vertical scroll', () => {
    expect(isScrolling(0, 8)).toBe(false);
    expect(isScrolling(4, 20)).toBe(true);
    expect(isScrolling(30, 20)).toBe(false);
  });
});
