import { describe, expect, it } from 'vitest';
import { pushConfig } from './config';
import { dailyRunDay } from './daily';
import { isAllowedPushEndpoint } from './endpoint';
import { assignedMessage, dailyMessage, shouldNotifyAssigned } from './messages';

describe('isAllowedPushEndpoint', () => {
  it.each([
    'https://fcm.googleapis.com/fcm/send/abc:def',
    'https://updates.push.services.mozilla.com/wpush/v2/abc',
    'https://web.push.apple.com/QABC',
    'https://wns2-par02p.notify.windows.com/w/?token=abc%3d',
  ])('accepts %s', (endpoint) => {
    expect(isAllowedPushEndpoint(endpoint)).toBe(true);
  });

  it.each([
    'http://fcm.googleapis.com/fcm/send/abc',
    'https://fcm.googleapis.com:8443/fcm/send/abc',
    'https://fcm.googleapis.com:443/fcm/send/abc',
    'https://user:pass@fcm.googleapis.com/x',
    'https://localhost/x',
    'https://127.0.0.1/x',
    'https://[::1]/x',
    'https://example.com/x',
    'https://fcm.googleapis.com.evil.test/x',
    'https://evilpush.apple.com/x',
    'https://push.apple.com/x',
    'https://notify.windows.com/x',
    'https://evil.test\\@fcm.googleapis.com/x',
    'https://evil.test#@fcm.googleapis.com/x',
    'https://FCM.googleapis.com/x',
    ' https://fcm.googleapis.com/x',
    'file:///etc/passwd',
    'not a url',
    `https://fcm.googleapis.com/${'a'.repeat(2000)}`,
  ])('rejects %s', (endpoint) => {
    expect(isAllowedPushEndpoint(endpoint)).toBe(false);
  });
});

describe('pushConfig', () => {
  // Well-formed but not real keys: only their length and alphabet matter here.
  const env = {
    VAPID_PUBLIC_KEY: 'A'.repeat(87),
    VAPID_PRIVATE_KEY: 'A'.repeat(43),
    VAPID_SUBJECT: 'https://example.test',
  };

  it('reads the three variables', () => {
    expect(pushConfig(env)).toEqual({
      publicKey: env.VAPID_PUBLIC_KEY,
      privateKey: env.VAPID_PRIVATE_KEY,
      subject: env.VAPID_SUBJECT,
    });
  });

  it.each([
    { VAPID_PUBLIC_KEY: '' },
    { VAPID_PRIVATE_KEY: undefined },
    { VAPID_SUBJECT: '' },
    { VAPID_SUBJECT: 'example.test' },
    { VAPID_PUBLIC_KEY: 'short' },
  ])('is off with %o', (change) => {
    expect(pushConfig({ ...env, ...change })).toBeNull();
  });
});

describe('shouldNotifyAssigned', () => {
  const pending = (assignee_id: string | null) => ({ assignee_id, done_on: null });

  it('tells someone another person hands a task to', () => {
    expect(shouldNotifyAssigned('me', null, pending('you'))).toBe(true);
    expect(shouldNotifyAssigned('me', 'me', pending('you'))).toBe(true);
  });

  it('stays quiet otherwise', () => {
    expect(shouldNotifyAssigned('me', null, pending('me'))).toBe(false);
    expect(shouldNotifyAssigned('me', null, pending(null))).toBe(false);
    expect(shouldNotifyAssigned('me', 'you', pending('you'))).toBe(false);
    expect(shouldNotifyAssigned('me', null, { assignee_id: 'you', done_on: '2026-01-01' })).toBe(false);
  });
});

describe('messages', () => {
  it('names who assigns, the task and when it is due', () => {
    expect(assignedMessage('Ana', { id: 't1', title: 'Sacar la basura', due_date: '2026-01-05' })).toEqual({
      title: 'Nueva tarea para ti',
      body: 'Ana: Sacar la basura (para el lunes 5 de enero)',
      url: '/tasks',
      tag: 'task-t1',
    });
    expect(assignedMessage('Ana', { id: 't1', title: 'Barrer', due_date: null }).body).toBe('Ana: Barrer');
  });

  it('lists three tasks, the rest as a count, and how many are late', () => {
    const tasks = [
      { title: 'Uno', due_date: '2026-01-01' },
      { title: 'Dos', due_date: '2026-01-02' },
      { title: 'Tres', due_date: '2026-01-03' },
      { title: 'Cuatro', due_date: '2026-01-03' },
      { title: 'Cinco', due_date: '2026-01-03' },
    ];

    expect(dailyMessage(tasks, '2026-01-03')?.body).toBe('Uno, Dos, Tres y 2 más. 2 atrasadas');
    expect(dailyMessage(tasks.slice(2, 3), '2026-01-03')?.body).toBe('Tres');
    expect(dailyMessage([], '2026-01-03')).toBeNull();
  });

  it('keeps long titles short', () => {
    const body = dailyMessage([{ title: 'x'.repeat(200), due_date: '2026-01-03' }], '2026-01-03')!.body;
    expect(body).toHaveLength(80);
  });
});

describe('dailyRunDay', () => {
  it.each([
    // Winter is UTC+1.
    ['2026-01-10T07:59:00Z', null],
    ['2026-01-10T08:00:00Z', '2026-01-10'],
    ['2026-01-10T19:59:00Z', '2026-01-10'],
    ['2026-01-10T20:00:00Z', null],
    // Summer is UTC+2.
    ['2026-07-10T06:59:00Z', null],
    ['2026-07-10T07:00:00Z', '2026-07-10'],
    ['2026-07-10T19:00:00Z', null],
    // The days the clocks change.
    ['2026-03-29T07:00:00Z', '2026-03-29'],
    ['2026-10-25T07:00:00Z', null],
    ['2026-10-25T08:00:00Z', '2026-10-25'],
    // Already the next day in Madrid, long before nine.
    ['2026-01-10T23:30:00Z', null],
  ])('at %s gives %s', (instant, day) => {
    expect(dailyRunDay(new Date(instant))).toBe(day);
  });
});
