import { createHash, randomBytes } from 'node:crypto';
import { and, eq, gt, lte, ne } from 'drizzle-orm';
import type { Db } from '../db/client';
import { sessions, users } from '../db/schema';
import { toSessionUser } from './session-user';

/** How long a session survives without being used. Using the app keeps pushing this forward. */
export const SESSION_TTL_SECONDS = 365 * 24 * 60 * 60;
/** A session is extended at most once per this period, so most requests write nothing. */
export const SESSION_RENEW_AFTER_SECONDS = 24 * 60 * 60;

const expiryFrom = (now: Date) => new Date(now.getTime() + SESSION_TTL_SECONDS * 1000);

/** True once the session has gone a full renewal period since it was last extended. */
export function isRenewalDue(expiresAt: Date, now = new Date()): boolean {
  const remainingSeconds = (expiresAt.getTime() - now.getTime()) / 1000;
  return remainingSeconds <= SESSION_TTL_SECONDS - SESSION_RENEW_AFTER_SECONDS;
}

const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');

export async function insertSession(db: Db, userId: string, now = new Date()): Promise<string> {
  const token = randomBytes(32).toString('base64url');
  await db.insert(sessions).values({
    tokenHash: hashToken(token),
    userId,
    expiresAt: expiryFrom(now),
  });
  return token;
}

export async function findSession(db: Db, token: string, now = new Date()) {
  const [row] = await db
    .select({ sessionId: sessions.id, expiresAt: sessions.expiresAt, user: users })
    .from(sessions)
    .innerJoin(users, eq(users.id, sessions.userId))
    .where(and(eq(sessions.tokenHash, hashToken(token)), gt(sessions.expiresAt, now)));
  return row ? { sessionId: row.sessionId, expiresAt: row.expiresAt, user: toSessionUser(row.user) } : null;
}

/** Pushes the expiry a full period ahead of `now`. Returns false when the session no longer exists. */
export async function extendSession(db: Db, sessionId: string, now = new Date()): Promise<boolean> {
  const rows = await db
    .update(sessions)
    .set({ expiresAt: expiryFrom(now) })
    .where(and(eq(sessions.id, sessionId), gt(sessions.expiresAt, now)))
    .returning({ id: sessions.id });
  return rows.length > 0;
}

export async function deleteSessionByToken(db: Db, token: string): Promise<void> {
  await db.delete(sessions).where(eq(sessions.tokenHash, hashToken(token)));
}

export async function deleteOtherSessions(db: Db, userId: string, keepSessionId: string): Promise<void> {
  await db.delete(sessions).where(and(eq(sessions.userId, userId), ne(sessions.id, keepSessionId)));
}

export async function deleteExpiredSessions(db: Db, now = new Date()): Promise<void> {
  await db.delete(sessions).where(lte(sessions.expiresAt, now));
}
