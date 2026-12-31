import { describe, expect, it } from 'vitest';
import { getPushState, usesKey } from './push';

describe('getPushState', () => {
  const ready = {
    available: true,
    iosNotInstalled: false,
    supported: true,
    permission: 'granted' as NotificationPermission,
    subscribed: true,
  };

  it.each([
    [{}, 'on'],
    [{ available: false }, 'unavailable'],
    [{ iosNotInstalled: true, supported: false }, 'ios-install'],
    [{ supported: false }, 'unsupported'],
    [{ permission: 'denied' as const }, 'denied'],
    [{ subscribed: false }, 'off'],
    [{ permission: 'default' as const }, 'off'],
  ])('with %o is %s', (change, state) => {
    expect(getPushState({ ...ready, ...change })).toBe(state);
  });
});

describe('usesKey', () => {
  const withKey = (bytes: number[] | null) =>
    ({ options: { applicationServerKey: bytes && new Uint8Array(bytes).buffer } }) as PushSubscription;

  it('tells a subscription made with other keys apart', () => {
    expect(usesKey(withKey([1, 2, 3]), 'AQID')).toBe(true);
    expect(usesKey(withKey([1, 2, 4]), 'AQID')).toBe(false);
    expect(usesKey(withKey(null), 'AQID')).toBe(true);
  });
});
