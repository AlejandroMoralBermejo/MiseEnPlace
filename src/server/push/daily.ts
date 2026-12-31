import { dueForToday } from '../../lib/tasks';
import type { Db } from '../db/client';
import { claimRun, hasRun, listDailySubscriptions } from '../repos/push';
import { listDueAssigned } from '../repos/tasks';
import { deliver, logPushError } from './deliver';
import { dailyMessage } from './messages';
import type { PushSender } from './sender';

const TTL_SECONDS = 6 * 60 * 60;
const TIME_ZONE = 'Europe/Madrid';
/** Sent from this hour. A server that was down at the time catches up until LAST_HOUR, exclusive. */
const FIRST_HOUR = 9;
const LAST_HOUR = 21;

const madrid = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE,
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  hourCycle: 'h23',
});

/** The Madrid date whose summary is due at `now`, or null outside the sending hours. */
export function dailyRunDay(now: Date): string | null {
  const parts = Object.fromEntries(madrid.formatToParts(now).map((part) => [part.type, part.value]));
  const hour = Number(parts.hour);
  return hour >= FIRST_HOUR && hour < LAST_HOUR ? `${parts.year}-${parts.month}-${parts.day}` : null;
}

/** Sends today's summaries if it is time and nobody has yet. */
export async function runDaily(db: Db, now: Date, send: PushSender): Promise<void> {
  const day = dailyRunDay(now);
  if (!day || (await hasRun(db, 'daily', day))) return;

  // Everything is read before claiming, so a database hiccup is retried a minute later.
  const subscriptions = await listDailySubscriptions(db);
  const due = await listDueAssigned(db, day);
  // Only the claimer sends; a crash from here on loses the day rather than sending it twice.
  if (!(await claimRun(db, 'daily', day))) return;

  const byUser = new Map<string, typeof subscriptions>();
  for (const subscription of subscriptions) {
    byUser.set(subscription.userId, [...(byUser.get(subscription.userId) ?? []), subscription]);
  }
  await Promise.all(
    [...byUser].map(async ([userId, own]) => {
      // The assignee column alone could cross tenants: the subscription's tenant is checked too.
      const tasks = due.filter((row) => row.tenantId === own[0].tenantId).map((row) => row.task);
      const message = dailyMessage(dueForToday(tasks, userId, day), day);
      if (message) await deliver(db, own, message, TTL_SECONDS, send).catch((e) => logPushError('Daily summary', e));
    }),
  );
}
