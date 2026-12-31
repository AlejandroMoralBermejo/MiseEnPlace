import { randomBytes } from 'node:crypto';
import { and, eq } from 'drizzle-orm';
import type { Db } from '../db/client';
import { tenants, users } from '../db/schema';
import { AppError } from '../errors';
import { hashPassword, verifyPassword } from './password';
import { deleteExpiredSessions, deleteOtherSessions } from './session-store';
import { toSessionUser } from './session-user';
import type { SessionUser } from './types';

export const normalizeEmail = (email: string) => email.trim().toLowerCase();

let dummyHash: Promise<string> | undefined;

/** Null for an unknown email and for a wrong password alike. */
export async function authenticate(db: Db, email: string, password: string): Promise<SessionUser | null> {
  const [user] = await db.select().from(users).where(eq(users.email, normalizeEmail(email)));

  if (!user) {
    // Spend the same work as a real check so timing does not reveal which emails exist.
    dummyHash ??= hashPassword(randomBytes(32).toString('hex'));
    await verifyPassword(await dummyHash, password);
    return null;
  }

  const { ok, needsRehash } = await verifyPassword(user.passwordHash, password);
  if (!ok) return null;

  if (needsRehash) {
    await db
      .update(users)
      .set({ passwordHash: await hashPassword(password) })
      .where(and(eq(users.id, user.id), eq(users.passwordHash, user.passwordHash)));
  }
  await deleteExpiredSessions(db);
  return toSessionUser(user);
}

/** Creates a tenant and its owner in one transaction. */
export async function registerTenant(
  db: Db,
  input: { tenant_name: string; full_name: string; email: string; password: string }
): Promise<SessionUser> {
  const passwordHash = await hashPassword(input.password);
  return db.transaction(async (tx) => {
    const [tenant] = await tx.insert(tenants).values({ name: input.tenant_name }).returning();
    const [user] = await tx
      .insert(users)
      .values({
        tenantId: tenant.id,
        email: normalizeEmail(input.email),
        passwordHash,
        fullName: input.full_name,
        role: 'owner',
      })
      .onConflictDoNothing({ target: users.email })
      .returning();
    // Throwing rolls the tenant back.
    if (!user) throw new AppError(409, 'EMAIL_TAKEN', 'Ese correo ya está registrado');
    return toSessionUser(user);
  });
}

export async function changePassword(
  db: Db,
  { userId, sessionId, current, next }: { userId: string; sessionId: string; current: string; next: string }
): Promise<void> {
  const [user] = await db.select().from(users).where(eq(users.id, userId));
  if (!user || !(await verifyPassword(user.passwordHash, current)).ok) {
    throw new AppError(400, 'WRONG_PASSWORD', 'La contraseña actual no es correcta');
  }
  const passwordHash = await hashPassword(next);
  await db.transaction(async (tx) => {
    await tx.update(users).set({ passwordHash }).where(eq(users.id, userId));
    await deleteOtherSessions(tx, userId, sessionId);
  });
}
