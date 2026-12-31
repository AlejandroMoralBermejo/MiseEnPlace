import { getDb } from '../db/client';
import { runDaily } from './daily';
import { logPushError } from './deliver';
import { webPushSender } from './sender';

const TICK_MS = 60_000;
const holder = globalThis as typeof globalThis & { mepScheduler?: NodeJS.Timeout };

/** The app is one long-lived process, so a timer is enough. Does nothing when push is off. */
export function startDailyScheduler(): void {
  const send = webPushSender();
  if (!send || holder.mepScheduler) return;

  let running = false;
  holder.mepScheduler = setInterval(async () => {
    if (running) return;
    running = true;
    try {
      await runDaily(getDb(), new Date(), send);
    } catch (error) {
      logPushError('Daily notifications', error);
    } finally {
      running = false;
    }
  }, TICK_MS);
  holder.mepScheduler.unref();
}
