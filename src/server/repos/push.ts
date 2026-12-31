import { and, desc, eq, inArray, sql } from 'drizzle-orm';
import type { Db } from '../db/client';
import { notificationRuns, pushSubscriptions as subs, users } from '../db/schema';

export const MAX_SUBSCRIPTIONS_PER_USER = 10;

export type StoredSubscription = typeof subs.$inferSelect;
export type NotificationKind = 'assigned' | 'daily';

const toPreferences = (row: StoredSubscription) => ({
  notify_assigned: row.notifyAssigned,
  notify_daily: row.notifyDaily,
});

// Every lookup by endpoint is also by user: knowing an endpoint gives no access to someone else's.
const own = (userId: string, endpoint: string) => and(eq(subs.userId, userId), eq(subs.endpoint, endpoint));

/**
 * Registers a browser for this user. One that belonged to somebody else changes hands, with the default
 * preferences. Past the limit the oldest ones go.
 */
export async function saveSubscription(
  db: Db,
  tenantId: string,
  userId: string,
  { endpoint, keys }: { endpoint: string; keys: { p256dh: string; auth: string } },
) {
  return db.transaction(async (tx) => {
    const sameUser = sql`${subs.userId} = excluded.user_id`;
    const [row] = await tx
      .insert(subs)
      .values({ tenantId, userId, endpoint, p256dh: keys.p256dh, auth: keys.auth })
      .onConflictDoUpdate({
        target: subs.endpoint,
        set: {
          tenantId,
          userId,
          p256dh: keys.p256dh,
          auth: keys.auth,
          notifyAssigned: sql`case when ${sameUser} then ${subs.notifyAssigned} else true end`,
          notifyDaily: sql`case when ${sameUser} then ${subs.notifyDaily} else true end`,
          // Counts as new, so it is not the next one to be dropped.
          createdAt: sql`now()`,
        },
      })
      .returning();

    const extra = await tx
      .select({ id: subs.id })
      .from(subs)
      .where(eq(subs.userId, userId))
      .orderBy(desc(subs.createdAt), desc(subs.id))
      .offset(MAX_SUBSCRIPTIONS_PER_USER);
    if (extra.length) await tx.delete(subs).where(inArray(subs.id, extra.map((old) => old.id)));

    return toPreferences(row);
  });
}

export async function getPreferences(db: Db, userId: string, endpoint: string) {
  const [row] = await db.select().from(subs).where(own(userId, endpoint));
  return row ? toPreferences(row) : null;
}

export async function setPreferences(
  db: Db,
  userId: string,
  endpoint: string,
  patch: { notify_assigned?: boolean; notify_daily?: boolean },
) {
  const [row] = await db
    .update(subs)
    .set({ notifyAssigned: patch.notify_assigned, notifyDaily: patch.notify_daily })
    .where(own(userId, endpoint))
    .returning();
  return row ? toPreferences(row) : null;
}

export async function deleteSubscription(db: Db, userId: string, endpoint: string): Promise<void> {
  await db.delete(subs).where(own(userId, endpoint));
}

/** A person's browsers, all of them or only those that want `kind`. */
export async function listSubscriptions(db: Db, tenantId: string, userId: string, kind?: NotificationKind) {
  const wanted = kind && eq(kind === 'assigned' ? subs.notifyAssigned : subs.notifyDaily, true);
  return db.select().from(subs).where(and(eq(subs.tenantId, tenantId), eq(subs.userId, userId), wanted));
}

/** Across every tenant, for the scheduler. The join drops a row whose tenant is not its user's. */
export async function listDailySubscriptions(db: Db): Promise<StoredSubscription[]> {
  const rows = await db
    .select({ subscription: subs })
    .from(subs)
    .innerJoin(users, and(eq(users.id, subs.userId), eq(users.tenantId, subs.tenantId)))
    .where(eq(subs.notifyDaily, true));
  return rows.map((row) => row.subscription);
}

export async function removeById(db: Db, id: string): Promise<void> {
  await db.delete(subs).where(eq(subs.id, id));
}

export async function markSent(db: Db, id: string): Promise<void> {
  await db.update(subs).set({ lastSuccessAt: sql`now()` }).where(eq(subs.id, id));
}

export async function hasRun(db: Db, kind: NotificationKind, day: string): Promise<boolean> {
  const rows = await db
    .select()
    .from(notificationRuns)
    .where(and(eq(notificationRuns.kind, kind), eq(notificationRuns.day, day)));
  return rows.length > 0;
}

/** True only for whoever gets there first. */
export async function claimRun(db: Db, kind: NotificationKind, day: string): Promise<boolean> {
  const rows = await db.insert(notificationRuns).values({ kind, day }).onConflictDoNothing().returning();
  return rows.length > 0;
}
