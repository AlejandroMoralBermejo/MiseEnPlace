import type { Db } from '../db/client';
import { markSent, removeById, type StoredSubscription } from '../repos/push';
import { isAllowedPushEndpoint } from './endpoint';
import type { PushPayload, PushSender } from './sender';

/** Sends to each subscription, forgetting the dead ones. Returns how many went out. */
export async function deliver(
  db: Db,
  subscriptions: StoredSubscription[],
  payload: PushPayload,
  ttlSeconds: number,
  send: PushSender,
): Promise<number> {
  const results = await Promise.allSettled(
    subscriptions.map(async (subscription) => {
      // Checked again here: the list of allowed services may have changed since it was stored.
      if (!isAllowedPushEndpoint(subscription.endpoint)) return false;
      const result = await send(subscription, payload, ttlSeconds);
      if (result === 'gone') await removeById(db, subscription.id);
      if (result === 'sent') await markSent(db, subscription.id);
      return result === 'sent';
    }),
  );
  return results.filter((result) => result.status === 'fulfilled' && result.value).length;
}

/** A database error's message carries the query parameters, endpoints included: log only its kind. */
export function logPushError(what: string, error: unknown) {
  const cause = (error as { cause?: { code?: string } } | null)?.cause;
  console.error(`${what} failed:`, cause?.code ?? (error instanceof Error ? error.name : 'unknown error'));
}
