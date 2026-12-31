import { and, asc, eq } from 'drizzle-orm';
import { OWNER_ONLY_MESSAGE, memberActionError, type House } from '../../lib/house';
import { hashPassword } from '../auth/password';
import { normalizeEmail } from '../auth/service';
import type { SessionUser } from '../auth/types';
import type { Db } from '../db/client';
import { sessions, tenants, users } from '../db/schema';
import { AppError, notFound } from '../errors';
import { removeFiles } from '../storage/uploads';
import { releaseMember } from './gifts';

// Every function is scoped to the tenant of `actor`, which always comes from the session.

const ownerOnly = () => new AppError(403, 'OWNER_ONLY', OWNER_ONLY_MESSAGE);

function assertOwner(actor: SessionUser) {
  if (actor.role !== 'owner') throw ownerOnly();
}

/**
 * Checks the role again inside the transaction, locking the owners of the house: two owners
 * removing each other at the same time cannot leave it without one.
 */
async function lockOwner(tx: Db, actor: SessionUser) {
  const owners = await tx
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.tenantId, actor.tenant_id), eq(users.role, 'owner')))
    .orderBy(asc(users.id))
    .for('update');
  if (!owners.some((owner) => owner.id === actor.id)) throw ownerOnly();
}

const inHouse = (actor: SessionUser, memberId: string) =>
  and(eq(users.tenantId, actor.tenant_id), eq(users.id, memberId));

export async function getHouse(db: Db, tenantId: string): Promise<House> {
  const [tenant] = await db.select({ name: tenants.name }).from(tenants).where(eq(tenants.id, tenantId));
  if (!tenant) throw notFound();
  const rows = await db
    .select({ id: users.id, fullName: users.fullName, email: users.email, role: users.role })
    .from(users)
    .where(eq(users.tenantId, tenantId))
    .orderBy(asc(users.fullName), asc(users.id));
  return {
    name: tenant.name,
    members: rows.map((row) => ({ id: row.id, full_name: row.fullName, email: row.email, role: row.role })),
  };
}

export async function renameHouse(db: Db, actor: SessionUser, name: string): Promise<void> {
  assertOwner(actor);
  await db.transaction(async (tx) => {
    await lockOwner(tx, actor);
    await tx.update(tenants).set({ name }).where(eq(tenants.id, actor.tenant_id));
  });
}

export async function addMember(
  db: Db,
  actor: SessionUser,
  input: { full_name: string; email: string; password: string }
) {
  assertOwner(actor);
  const passwordHash = await hashPassword(input.password);
  return db.transaction(async (tx) => {
    await lockOwner(tx, actor);
    const [row] = await tx
      .insert(users)
      .values({
        tenantId: actor.tenant_id,
        email: normalizeEmail(input.email),
        passwordHash,
        fullName: input.full_name,
        role: 'member',
      })
      .onConflictDoNothing({ target: users.email })
      .returning();
    // Deliberately vague: the address may belong to someone in another house.
    if (!row) throw new AppError(409, 'EMAIL_UNAVAILABLE', 'Ese correo no se puede usar');
    return { id: row.id, full_name: row.fullName, email: row.email, role: row.role };
  });
}

function assertCanActOn(actor: SessionUser, memberId: string, selfMessage: string) {
  const error = memberActionError(actor, memberId);
  if (error === 'NOT_OWNER') throw ownerOnly();
  if (error === 'SELF') throw new AppError(400, 'SELF', selfMessage);
}

/** The only password recovery there is: it also signs the member out everywhere. */
export async function setMemberPassword(db: Db, actor: SessionUser, memberId: string, password: string): Promise<void> {
  // One's own password goes through the account screen, which asks for the current one.
  assertCanActOn(actor, memberId, 'Cambia tu contraseña desde Mi cuenta');
  const passwordHash = await hashPassword(password);
  await db.transaction(async (tx) => {
    await lockOwner(tx, actor);
    const updated = await tx.update(users).set({ passwordHash }).where(inHouse(actor, memberId)).returning({ id: users.id });
    if (!updated.length) throw notFound();
    await tx.delete(sessions).where(eq(sessions.userId, memberId));
  });
}

/**
 * Household data stays: the foreign keys drop their sessions and set to null every other
 * reference, such as the meals and tasks they were responsible for. Their wish list is theirs
 * alone and goes with them, and secret santa draws they were in have to be made again.
 */
export async function removeMember(db: Db, actor: SessionUser, memberId: string): Promise<void> {
  assertCanActOn(actor, memberId, 'No puedes quitarte a ti mismo de la casa');
  const removed = await db.transaction(async (tx) => {
    await lockOwner(tx, actor);
    const photos = await releaseMember(tx, actor.tenant_id, memberId);
    const deleted = await tx.delete(users).where(inHouse(actor, memberId)).returning({ id: users.id });
    if (!deleted.length) throw notFound();
    return photos;
  });
  await removeFiles(removed);
}
