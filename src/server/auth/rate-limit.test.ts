import { describe, expect, it } from 'vitest';
import { clientIp, createLoginLimiter } from './rate-limit';

const MINUTE = 60_000;

function setup() {
  let time = 0;
  const limiter = createLoginLimiter(() => time);
  return { limiter, advance: (ms: number) => (time += ms) };
}

const fail = (limiter: ReturnType<typeof createLoginLimiter>, times: number, ip: string, email: string) => {
  for (let i = 0; i < times; i++) expect(limiter.tryAttempt(ip, email)).toBe(true);
};

describe('login limiter', () => {
  it('blocks the sixth attempt of one ip and email for 15 minutes', () => {
    const { limiter, advance } = setup();
    fail(limiter, 5, '1.1.1.1', 'a@example.test');

    expect(limiter.tryAttempt('1.1.1.1', 'a@example.test')).toBe(false);
    expect(limiter.tryAttempt('2.2.2.2', 'a@example.test')).toBe(true);
    advance(15 * MINUTE);
    expect(limiter.tryAttempt('1.1.1.1', 'a@example.test')).toBe(true);
  });

  it('blocks an ip after 30 attempts across emails', () => {
    const { limiter } = setup();
    for (let i = 0; i < 30; i++) fail(limiter, 1, '1.1.1.1', `user${i}@example.test`);

    expect(limiter.tryAttempt('1.1.1.1', 'other@example.test')).toBe(false);
  });

  it('a successful login resets the pair and does not count against the ip', () => {
    const { limiter } = setup();
    for (let i = 0; i < 40; i++) {
      expect(limiter.tryAttempt('1.1.1.1', 'a@example.test')).toBe(true);
      limiter.succeed('1.1.1.1', 'a@example.test');
    }
  });
});

describe('clientIp', () => {
  it.each([
    ['198.51.100.9, 203.0.113.7', '203.0.113.7'],
    ['203.0.113.7', '203.0.113.7'],
    [null, 'unknown'],
  ])('reads %s as %s', (header, expected) => {
    const request = new Request('http://app.test', { headers: header ? { 'x-forwarded-for': header } : {} });

    expect(clientIp(request)).toBe(expected);
  });
});
