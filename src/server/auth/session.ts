import { cookies } from 'next/headers';
import { getDb } from '../db/client';
import {
  SESSION_TTL_SECONDS,
  deleteSessionByToken,
  extendSession,
  findSession,
  insertSession,
  isRenewalDue,
} from './session-store';
import type { SessionUser } from './types';

export const SESSION_COOKIE = 'mep_session';

const cookieOptions = () => ({
  httpOnly: true,
  sameSite: 'lax' as const,
  path: '/',
  secure: process.env.NODE_ENV === 'production',
});

/** Route handlers only: cookies cannot be written from server components. */
export async function createSession(userId: string): Promise<void> {
  const token = await insertSession(getDb(), userId);
  (await cookies()).set(SESSION_COOKIE, token, { ...cookieOptions(), maxAge: SESSION_TTL_SECONDS });
}

export async function getCurrentSession() {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  return token ? findSession(getDb(), token) : null;
}

/**
 * Route handlers only. Keeps a session alive while it is used: once a day it pushes the expiry
 * forward in the database and re-sends the cookie with a fresh lifetime, so it only ends after
 * a full period without opening the app, on logout, or when the password changes.
 */
export async function renewSessionIfDue(session: { sessionId: string; expiresAt: Date }): Promise<void> {
  if (!isRenewalDue(session.expiresAt)) return;
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (!token || !(await extendSession(getDb(), session.sessionId))) return;
  store.set(SESSION_COOKIE, token, { ...cookieOptions(), maxAge: SESSION_TTL_SECONDS });
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  return (await getCurrentSession())?.user ?? null;
}

export async function destroySession(): Promise<void> {
  const store = await cookies();
  const token = store.get(SESSION_COOKIE)?.value;
  if (token) await deleteSessionByToken(getDb(), token);
  store.set(SESSION_COOKIE, '', { ...cookieOptions(), maxAge: 0 });
}
