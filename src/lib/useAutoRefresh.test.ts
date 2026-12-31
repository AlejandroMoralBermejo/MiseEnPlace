import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { startAutoRefresh } from './useAutoRefresh';

function setup() {
  const doc = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const win = new EventTarget();
  const load = vi.fn();
  const stop = startAutoRefresh(load, doc, win);
  const setVisibility = (state: 'visible' | 'hidden') => {
    doc.visibilityState = state;
    doc.dispatchEvent(new Event('visibilitychange'));
  };
  return { win, load, stop, setVisibility };
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('startAutoRefresh', () => {
  it('reloads every 20 seconds while visible, not on start', () => {
    const { load } = setup();
    expect(load).not.toHaveBeenCalled();
    vi.advanceTimersByTime(40_000);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it('never reloads while hidden', () => {
    const { win, load, setVisibility } = setup();
    setVisibility('hidden');
    win.dispatchEvent(new Event('focus'));
    vi.advanceTimersByTime(60_000);
    expect(load).not.toHaveBeenCalled();
  });

  it('reloads once when the tab comes back, even if focus fires too', () => {
    const { win, load, setVisibility } = setup();
    setVisibility('hidden');
    vi.advanceTimersByTime(5_000);
    setVisibility('visible');
    win.dispatchEvent(new Event('focus'));
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('reloads when the window gets the focus again', () => {
    const { win, load } = setup();
    vi.advanceTimersByTime(5_000);
    win.dispatchEvent(new Event('focus'));
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('stops completely after cleanup', () => {
    const { win, load, stop, setVisibility } = setup();
    stop();
    win.dispatchEvent(new Event('focus'));
    setVisibility('visible');
    vi.advanceTimersByTime(60_000);
    expect(load).not.toHaveBeenCalled();
  });
});
