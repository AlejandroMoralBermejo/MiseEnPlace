import { randomInt } from 'node:crypto';
import { and, asc, count, eq, inArray, sql } from 'drizzle-orm';
import { MIN_PARTICIPANTS, type OccasionKind, type WishKind } from '../../lib/gifts';
import type {
  GiftOccasion,
  GiftOccasionDetail,
  GiftOverview,
  MemberWishes,
  OccasionWishes,
  Wish,
} from '../../types';
import type { SessionUser } from '../auth/types';
import type { Db } from '../db/client';
import { giftOccasions, giftParticipants, giftPicks, users, wishes } from '../db/schema';
import { AppError, notFound } from '../errors';
import { removeFiles } from '../storage/uploads';
import { assertAttachable, deleteUploadRows } from './uploads';

// Every function is scoped to the tenant of `actor`, who always comes from the session.
//
// Secrecy, the point of this module:
// - Nothing about the picks on a wish ever reaches its owner: their own list is read without
//   looking at picks, and no screen or error that depends on a pick includes their wishes.
// - Who picked a wish never leaves this file: responses carry `taken` and `mine`.
// - A birthday honoree gets the occasion's name and date, nothing else.
// - A secret santa participant only learns their own recipient.

export interface WishInput {
  kind: WishKind;
  name: string;
  description: string;
  price: number | null;
  url: string | null;
  /** An upload of the same tenant that nothing else uses. */
  photo_id?: string | null;
}

/** The kind of a wish never changes, so a picked one cannot turn into something to avoid. */
export type WishPatch = Partial<Omit<WishInput, 'kind'>>;

export interface OccasionInput {
  name: string;
  kind: OccasionKind;
  date: string | null;
  honoree_id?: string | null;
  participant_ids?: string[];
}

/** Kind and honoree never change: it would open a birthday to the one it is a surprise for. */
export type OccasionPatch = Partial<Pick<OccasionInput, 'name' | 'date' | 'participant_ids'>>;

type OccasionRow = typeof giftOccasions.$inferSelect;
type ParticipantRow = typeof giftParticipants.$inferSelect;

function toWish(row: typeof wishes.$inferSelect): Wish {
  return {
    id: row.id,
    kind: row.kind,
    name: row.name,
    description: row.description,
    price: row.price,
    url: row.url,
    photo_id: row.photoId,
    created_at: row.createdAt.toISOString(),
  };
}

const wishesOf = (db: Db, tenantId: string, ownerId: string) =>
  db
    .select()
    .from(wishes)
    .where(and(eq(wishes.tenantId, tenantId), eq(wishes.ownerId, ownerId)))
    .orderBy(asc(wishes.createdAt), asc(wishes.id));

const ownWish = (actor: SessionUser, id: string) =>
  and(eq(wishes.tenantId, actor.tenant_id), eq(wishes.ownerId, actor.id), eq(wishes.id, id));

const occasionById = (actor: SessionUser, id: string) =>
  and(eq(giftOccasions.tenantId, actor.tenant_id), eq(giftOccasions.id, id));

async function memberIds(db: Db, tenantId: string): Promise<string[]> {
  const rows = await db.select({ id: users.id }).from(users).where(eq(users.tenantId, tenantId)).orderBy(asc(users.id));
  return rows.map((row) => row.id);
}

/** The foreign keys alone would accept users of another tenant. */
async function assertMembers(db: Db, tenantId: string, ids: string[]) {
  const known = new Set(await memberIds(db, tenantId));
  if (ids.some((id) => !known.has(id))) throw new AppError(400, 'INVALID_MEMBER', 'Persona no válida');
}

// --- Wish lists ---------------------------------------------------------------------------------

export async function listMyWishes(db: Db, actor: SessionUser): Promise<Wish[]> {
  return (await wishesOf(db, actor.tenant_id, actor.id)).map(toWish);
}

const splitByKind = <T extends Wish>(list: T[]) => ({
  wanted: list.filter((wish) => wish.kind === 'wanted'),
  avoid: list.filter((wish) => wish.kind === 'avoid'),
});

/** A list read outside any occasion: read-only, with nothing about picks. Null if no such member. */
export async function getMemberWishes(db: Db, actor: SessionUser, memberId: string): Promise<MemberWishes | null> {
  if (!(await memberIds(db, actor.tenant_id)).includes(memberId)) return null;
  const list = (await wishesOf(db, actor.tenant_id, memberId)).map(toWish);
  return { member_id: memberId, ...splitByKind(list) };
}

export async function createWish(db: Db, actor: SessionUser, input: WishInput): Promise<Wish> {
  return db.transaction(async (tx) => {
    await assertAttachable(tx, actor.tenant_id, [input.photo_id]);
    const [row] = await tx
      .insert(wishes)
      .values({
        tenantId: actor.tenant_id,
        ownerId: actor.id,
        kind: input.kind,
        name: input.name,
        description: input.description,
        price: input.price,
        url: input.url,
        photoId: input.photo_id,
      })
      .returning();
    return toWish(row);
  });
}

/** Null unless the wish is the caller's own. A pick on it survives the change. */
export async function updateWish(db: Db, actor: SessionUser, id: string, patch: WishPatch): Promise<Wish | null> {
  const { wish, removed } = await db.transaction(async (tx) => {
    const [current] = await tx.select({ photoId: wishes.photoId }).from(wishes).where(ownWish(actor, id)).for('update');
    if (!current) return { wish: null, removed: [] };

    await assertAttachable(tx, actor.tenant_id, [patch.photo_id], id);
    const [row] = await tx
      .update(wishes)
      .set({
        name: patch.name,
        description: patch.description,
        price: patch.price,
        url: patch.url,
        photoId: patch.photo_id,
      })
      .where(ownWish(actor, id))
      .returning();
    const replaced = patch.photo_id !== undefined && patch.photo_id !== current.photoId;
    return {
      wish: toWish(row),
      removed: replaced ? await deleteUploadRows(tx, actor.tenant_id, [current.photoId]) : [],
    };
  });
  await removeFiles(removed);
  return wish;
}

/** A pick on the wish goes with it, without the owner being told there was one. */
export async function deleteWish(db: Db, actor: SessionUser, id: string): Promise<boolean> {
  const { deleted, removed } = await db.transaction(async (tx) => {
    const rows = await tx.delete(wishes).where(ownWish(actor, id)).returning({ photoId: wishes.photoId });
    const photos = rows.map((row) => row.photoId);
    return { deleted: rows.length > 0, removed: await deleteUploadRows(tx, actor.tenant_id, photos) };
  });
  await removeFiles(removed);
  return deleted;
}

// --- Occasions ----------------------------------------------------------------------------------

/** Derived, so it stops being true by itself when a participant disappears. */
const isDrawn = (participants: ParticipantRow[]) =>
  participants.length >= MIN_PARTICIPANTS && participants.every((p) => p.recipientId !== null);

const canManage = (actor: SessionUser, row: OccasionRow) => actor.role === 'owner' || row.createdBy === actor.id;

/** What the caller may know about an occasion. The only place that reads `recipientId` for a response. */
function toOccasion(actor: SessionUser, row: OccasionRow, participants: ParticipantRow[], myPicks = 0): GiftOccasion {
  const surprise = row.kind === 'birthday' && row.honoreeId === actor.id;
  const drawn = row.kind === 'secret_santa' && isDrawn(participants);
  return {
    id: row.id,
    name: row.name,
    kind: row.kind,
    date: row.date,
    honoree_id: row.honoreeId,
    can_manage: canManage(actor, row),
    surprise,
    drawn,
    participant_ids: participants.map((p) => p.userId).sort(),
    recipient_id: drawn ? (participants.find((p) => p.userId === actor.id)?.recipientId ?? null) : null,
    my_picks: surprise ? 0 : myPicks,
  };
}

/** Whose lists the caller can open and pick from in this occasion. Never their own. */
function receivers(actor: SessionUser, occasion: GiftOccasion, members: string[]): string[] {
  if (occasion.kind === 'general') return members.filter((id) => id !== actor.id);
  if (occasion.kind === 'birthday') return occasion.surprise ? [] : [occasion.honoree_id!];
  return occasion.recipient_id ? [occasion.recipient_id] : [];
}

function assertReceiver(actor: SessionUser, occasion: GiftOccasion, members: string[], ownerId: string) {
  if (occasion.surprise) throw new AppError(403, 'SURPRISE', 'Es una sorpresa');
  if (!receivers(actor, occasion, members).includes(ownerId)) {
    throw new AppError(403, 'NOT_YOUR_LIST', 'No puedes elegir de esta lista en esta ocasión');
  }
}

const participantsOf = (db: Db, occasionId: string) =>
  db.select().from(giftParticipants).where(eq(giftParticipants.occasionId, occasionId));

async function findOccasion(db: Db, actor: SessionUser, id: string, lock = false) {
  const query = db.select().from(giftOccasions).where(occasionById(actor, id));
  const [row] = await (lock ? query.for('update') : query);
  if (!row) return null;
  return { row, participants: await participantsOf(db, id) };
}

/** Locks the occasion for a change that only its creator or the house owner can make. */
async function lockManaged(tx: Db, actor: SessionUser, id: string) {
  const found = await findOccasion(tx, actor, id, true);
  if (found && !canManage(actor, found.row)) {
    throw new AppError(403, 'NOT_ALLOWED', 'Solo quien creó la ocasión o administra la casa puede cambiarla');
  }
  return found;
}

const myPicksIn = (actor: SessionUser) => eq(giftPicks.pickerId, actor.id);

export async function getOverview(db: Db, actor: SessionUser): Promise<GiftOverview> {
  const members = await memberIds(db, actor.tenant_id);
  const totals = await db
    .select({ ownerId: wishes.ownerId, kind: wishes.kind, total: count() })
    .from(wishes)
    .where(eq(wishes.tenantId, actor.tenant_id))
    .groupBy(wishes.ownerId, wishes.kind);
  const total = (ownerId: string, kind: WishKind) =>
    totals.find((t) => t.ownerId === ownerId && t.kind === kind)?.total ?? 0;

  const rows = await db
    .select()
    .from(giftOccasions)
    .where(eq(giftOccasions.tenantId, actor.tenant_id))
    .orderBy(asc(giftOccasions.date), asc(giftOccasions.createdAt), asc(giftOccasions.id));
  const participants = rows.length
    ? await db
        .select()
        .from(giftParticipants)
        .where(
          inArray(
            giftParticipants.occasionId,
            rows.map((row) => row.id)
          )
        )
    : [];
  const picks = await db
    .select({ occasionId: giftPicks.occasionId })
    .from(giftPicks)
    .innerJoin(giftOccasions, eq(giftPicks.occasionId, giftOccasions.id))
    .where(and(eq(giftOccasions.tenantId, actor.tenant_id), myPicksIn(actor)));

  return {
    mine: { wanted: total(actor.id, 'wanted'), avoid: total(actor.id, 'avoid') },
    members: members.filter((id) => id !== actor.id).map((id) => ({ id, wishes: total(id, 'wanted') })),
    occasions: rows.map((row) =>
      toOccasion(
        actor,
        row,
        participants.filter((p) => p.occasionId === row.id),
        picks.filter((p) => p.occasionId === row.id).length
      )
    ),
  };
}

async function occasionPicks(db: Db, actor: SessionUser, occasionId: string): Promise<number> {
  const [{ total }] = await db
    .select({ total: count() })
    .from(giftPicks)
    .where(and(eq(giftPicks.occasionId, occasionId), myPicksIn(actor)));
  return total;
}

export async function getOccasion(db: Db, actor: SessionUser, id: string): Promise<GiftOccasionDetail | null> {
  const found = await findOccasion(db, actor, id);
  if (!found) return null;
  const occasion = toOccasion(actor, found.row, found.participants, await occasionPicks(db, actor, id));
  // A surprise says nothing about who takes part either.
  if (occasion.surprise) return { ...occasion, people: [] };

  const ids = receivers(actor, occasion, await memberIds(db, actor.tenant_id));
  const rows = ids.length
    ? await db
        .select({
          ownerId: wishes.ownerId,
          name: wishes.name,
          occasionId: giftPicks.occasionId,
          pickerId: giftPicks.pickerId,
        })
        .from(wishes)
        .leftJoin(giftPicks, eq(giftPicks.wishId, wishes.id))
        .where(and(eq(wishes.tenantId, actor.tenant_id), eq(wishes.kind, 'wanted'), inArray(wishes.ownerId, ids)))
        .orderBy(asc(wishes.createdAt), asc(wishes.id))
    : [];

  return {
    ...occasion,
    people: ids.map((personId) => {
      const list = rows.filter((row) => row.ownerId === personId);
      return {
        id: personId,
        wishes: list.length,
        taken: list.filter((row) => row.pickerId !== null).length,
        my_picks: list.filter((row) => row.pickerId === actor.id && row.occasionId === id).map((row) => row.name),
      };
    }),
  };
}

/** Someone's list inside an occasion. Null if the occasion or the member is not in the house. */
export async function getOccasionWishes(
  db: Db,
  actor: SessionUser,
  occasionId: string,
  memberId: string
): Promise<OccasionWishes | null> {
  const found = await findOccasion(db, actor, occasionId);
  const members = await memberIds(db, actor.tenant_id);
  if (!found || !members.includes(memberId)) return null;
  const occasion = toOccasion(actor, found.row, found.participants, await occasionPicks(db, actor, occasionId));
  // Before any pick is read: the caller's own list can never get past this.
  assertReceiver(actor, occasion, members, memberId);

  const rows = await db
    .select({ wish: wishes, pickerId: giftPicks.pickerId })
    .from(wishes)
    .leftJoin(giftPicks, eq(giftPicks.wishId, wishes.id))
    .where(and(eq(wishes.tenantId, actor.tenant_id), eq(wishes.ownerId, memberId)))
    .orderBy(asc(wishes.createdAt), asc(wishes.id));
  return {
    occasion,
    member_id: memberId,
    wanted: rows
      .filter((row) => row.wish.kind === 'wanted')
      .map((row) => ({ ...toWish(row.wish), taken: row.pickerId !== null, mine: row.pickerId === actor.id })),
    avoid: rows.filter((row) => row.wish.kind === 'avoid').map((row) => toWish(row.wish)),
  };
}

function assertEnough(ids: string[]) {
  if (ids.length < MIN_PARTICIPANTS) {
    throw new AppError(400, 'NEED_PARTICIPANTS', `El amigo invisible necesita al menos ${MIN_PARTICIPANTS} personas`);
  }
}

export async function createOccasion(db: Db, actor: SessionUser, input: OccasionInput): Promise<GiftOccasion> {
  const honoreeId = input.kind === 'birthday' ? (input.honoree_id ?? null) : null;
  if (input.kind === 'birthday' && !honoreeId) {
    throw new AppError(400, 'NEED_HONOREE', 'Elige para quién es');
  }
  const ids = input.kind === 'secret_santa' ? [...new Set(input.participant_ids ?? [])] : [];
  if (input.kind === 'secret_santa') assertEnough(ids);
  await assertMembers(db, actor.tenant_id, honoreeId ? [honoreeId] : ids);

  return db.transaction(async (tx) => {
    const [row] = await tx
      .insert(giftOccasions)
      .values({
        tenantId: actor.tenant_id,
        name: input.name,
        kind: input.kind,
        date: input.date,
        honoreeId,
        createdBy: actor.id,
      })
      .returning();
    if (ids.length) await tx.insert(giftParticipants).values(ids.map((userId) => ({ occasionId: row.id, userId })));
    return toOccasion(actor, row, await participantsOf(tx, row.id));
  });
}

/** Null when the occasion does not exist in this tenant. */
export async function updateOccasion(
  db: Db,
  actor: SessionUser,
  id: string,
  patch: OccasionPatch
): Promise<GiftOccasion | null> {
  return db.transaction(async (tx) => {
    const found = await lockManaged(tx, actor, id);
    if (!found) return null;
    let { row, participants } = found;

    if (patch.participant_ids !== undefined) {
      if (row.kind !== 'secret_santa') {
        throw new AppError(400, 'NOT_SECRET_SANTA', 'Solo el amigo invisible tiene participantes');
      }
      const ids = [...new Set(patch.participant_ids)].sort();
      const current = participants.map((p) => p.userId).sort();
      if (ids.join() !== current.join()) {
        if (isDrawn(participants)) {
          throw new AppError(409, 'DRAW_DONE', 'Anula el sorteo para cambiar quién participa');
        }
        assertEnough(ids);
        await assertMembers(tx, actor.tenant_id, ids);
        await tx.delete(giftParticipants).where(eq(giftParticipants.occasionId, id));
        await tx.insert(giftParticipants).values(ids.map((userId) => ({ occasionId: id, userId })));
        participants = await participantsOf(tx, id);
      }
    }

    if (patch.name !== undefined || patch.date !== undefined) {
      [row] = await tx
        .update(giftOccasions)
        .set({ name: patch.name, date: patch.date })
        .where(occasionById(actor, id))
        .returning();
    }
    return toOccasion(actor, row, participants, await occasionPicks(tx, actor, id));
  });
}

/** Its picks are released. */
export async function deleteOccasion(db: Db, actor: SessionUser, id: string): Promise<boolean> {
  return db.transaction(async (tx) => {
    if (!(await lockManaged(tx, actor, id))) return false;
    await tx.delete(giftOccasions).where(occasionById(actor, id));
    return true;
  });
}

// --- Secret santa -------------------------------------------------------------------------------

/** A random permutation of 0..length-1 that moves every position, by rejection so all are equally likely. */
export function derangement(length: number): number[] {
  if (length < 2) throw new Error('A derangement needs at least two');
  for (;;) {
    const result = Array.from({ length }, (_, i) => i);
    for (let i = length - 1; i > 0; i--) {
      const j = randomInt(i + 1);
      [result[i], result[j]] = [result[j], result[i]];
    }
    if (result.every((value, i) => value !== i)) return result;
  }
}

/** Forgets every recipient and releases the picks made for them. */
async function clearDraw(tx: Db, occasionId: string) {
  await tx.update(giftParticipants).set({ recipientId: null }).where(eq(giftParticipants.occasionId, occasionId));
  await tx.delete(giftPicks).where(eq(giftPicks.occasionId, occasionId));
}

async function lockSecretSanta(tx: Db, actor: SessionUser, id: string) {
  const found = await lockManaged(tx, actor, id);
  if (found && found.row.kind !== 'secret_santa') {
    throw new AppError(400, 'NOT_SECRET_SANTA', 'Solo el amigo invisible tiene sorteo');
  }
  return found;
}

/** `redo` is the confirmation needed to replace a draw already made. */
export async function drawOccasion(db: Db, actor: SessionUser, id: string, redo = false): Promise<GiftOccasion | null> {
  return db.transaction(async (tx) => {
    const found = await lockSecretSanta(tx, actor, id);
    if (!found) return null;
    const ids = found.participants.map((p) => p.userId).sort();
    assertEnough(ids);
    if (isDrawn(found.participants) && !redo) throw new AppError(409, 'ALREADY_DRAWN', 'El sorteo ya está hecho');

    await clearDraw(tx, id);
    const order = derangement(ids.length);
    for (const [i, userId] of ids.entries()) {
      await tx
        .update(giftParticipants)
        .set({ recipientId: ids[order[i]] })
        .where(and(eq(giftParticipants.occasionId, id), eq(giftParticipants.userId, userId)));
    }
    return toOccasion(actor, found.row, await participantsOf(tx, id));
  });
}

export async function resetDraw(db: Db, actor: SessionUser, id: string): Promise<GiftOccasion | null> {
  return db.transaction(async (tx) => {
    const found = await lockSecretSanta(tx, actor, id);
    if (!found) return null;
    await clearDraw(tx, id);
    return toOccasion(actor, found.row, await participantsOf(tx, id));
  });
}

// --- Picks --------------------------------------------------------------------------------------

export async function pickWish(db: Db, actor: SessionUser, occasionId: string, wishId: string): Promise<void> {
  await db.transaction(async (tx) => {
    const found = await findOccasion(tx, actor, occasionId, true);
    if (!found) throw notFound();
    const [wish] = await tx
      .select({ ownerId: wishes.ownerId, kind: wishes.kind })
      .from(wishes)
      .where(and(eq(wishes.tenantId, actor.tenant_id), eq(wishes.id, wishId)))
      .for('update');
    if (!wish) throw notFound();
    // Decided before any pick is looked at, so the answer to an owner never depends on one.
    if (wish.ownerId === actor.id) throw new AppError(403, 'OWN_WISH', 'No puedes elegir tus propios deseos');
    const occasion = toOccasion(actor, found.row, found.participants);
    assertReceiver(actor, occasion, await memberIds(tx, actor.tenant_id), wish.ownerId);
    if (wish.kind !== 'wanted') throw new AppError(400, 'NOT_PICKABLE', 'Eso es algo que prefiere evitar');

    const inserted = await tx
      .insert(giftPicks)
      .values({ wishId, occasionId, pickerId: actor.id })
      .onConflictDoNothing({ target: giftPicks.wishId })
      .returning({ wishId: giftPicks.wishId });
    if (inserted.length) return;
    const [existing] = await tx.select({ pickerId: giftPicks.pickerId }).from(giftPicks).where(eq(giftPicks.wishId, wishId));
    if (existing?.pickerId !== actor.id) throw new AppError(409, 'TAKEN', 'Ya lo ha elegido otra persona');
  });
}

/** Only the picker can undo a pick; to anyone else there is nothing there. */
export async function unpickWish(db: Db, actor: SessionUser, wishId: string): Promise<boolean> {
  const rows = await db
    .delete(giftPicks)
    .where(
      and(
        eq(giftPicks.wishId, wishId),
        myPicksIn(actor),
        sql`exists (select 1 from ${wishes} where ${wishes.id} = ${giftPicks.wishId} and ${wishes.tenantId} = ${actor.tenant_id})`
      )
    )
    .returning({ wishId: giftPicks.wishId });
  return rows.length > 0;
}

// --- Leaving the house --------------------------------------------------------------------------

/**
 * Run before a member is deleted, in the same transaction: their wishes go with their photos, and
 * every draw they were part of is cancelled. The foreign keys release their own picks. Returns the
 * upload ids whose files the caller must remove after committing.
 */
export async function releaseMember(tx: Db, tenantId: string, memberId: string): Promise<string[]> {
  const draws = await tx
    .select({ id: giftOccasions.id })
    .from(giftOccasions)
    .innerJoin(giftParticipants, eq(giftParticipants.occasionId, giftOccasions.id))
    .where(and(eq(giftOccasions.tenantId, tenantId), eq(giftParticipants.userId, memberId)));
  for (const { id } of draws) await clearDraw(tx, id);

  const rows = await tx
    .delete(wishes)
    .where(and(eq(wishes.tenantId, tenantId), eq(wishes.ownerId, memberId)))
    .returning({ photoId: wishes.photoId });
  return deleteUploadRows(
    tx,
    tenantId,
    rows.map((row) => row.photoId)
  );
}
