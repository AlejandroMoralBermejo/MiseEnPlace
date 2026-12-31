import { randomUUID } from 'node:crypto';
import { and, eq, inArray } from 'drizzle-orm';
import type { Db } from '../db/client';
import { shoppingList, uploads, wishes } from '../db/schema';
import { AppError } from '../errors';
import { detectImageMime } from '../storage/image-type';
import { removeFiles, writeUpload } from '../storage/uploads';

// Every function is scoped to a tenant, which always comes from the session. A module that
// starts referencing uploads must also be added to `isInUse` and to scripts/cleanup-uploads.mjs.

const byId = (tenantId: string, id: string) => and(eq(uploads.tenantId, tenantId), eq(uploads.id, id));

const invalidPhoto = () => new AppError(400, 'INVALID_PHOTO', 'Esa foto ya no está disponible. Vuelve a elegirla.');

/** Stores an image that nothing references yet. */
export async function createUpload(db: Db, tenantId: string, userId: string, bytes: Uint8Array) {
  const mime = detectImageMime(bytes);
  if (!mime) throw new AppError(415, 'UNSUPPORTED_IMAGE', 'Solo se admiten imágenes JPG, PNG o WebP');

  const id = randomUUID();
  await writeUpload(id, bytes);
  try {
    await db.insert(uploads).values({ id, tenantId, mime, size: bytes.byteLength, createdBy: userId });
  } catch (error) {
    await removeFiles([id]);
    throw error;
  }
  return { id, mime, size: bytes.byteLength };
}

export async function getUpload(db: Db, tenantId: string, id: string) {
  const [row] = await db.select({ id: uploads.id, mime: uploads.mime }).from(uploads).where(byId(tenantId, id));
  return row ?? null;
}

async function isInUse(db: Db, id: string, exceptRowId?: number | string): Promise<boolean> {
  const items = await db.select({ id: shoppingList.id }).from(shoppingList).where(eq(shoppingList.photoId, id));
  const wished = await db.select({ id: wishes.id }).from(wishes).where(eq(wishes.photoId, id));
  return [...items, ...wished].some((row) => row.id !== exceptRowId);
}

/**
 * Throws unless every id is an upload of the tenant that nothing else uses (`rowId` is the
 * row being updated). Call inside the transaction that attaches them: the row lock keeps two
 * requests from taking the same upload. Null and undefined mean "no photo".
 */
export async function assertAttachable(
  tx: Db,
  tenantId: string,
  ids: (string | null | undefined)[],
  rowId?: number | string
): Promise<void> {
  const wanted = ids.filter((id): id is string => !!id);
  if (wanted.length === 0) return;
  if (new Set(wanted).size !== wanted.length) throw invalidPhoto();
  for (const id of wanted) {
    const [row] = await tx.select({ id: uploads.id }).from(uploads).where(byId(tenantId, id)).for('update');
    if (!row || (await isInUse(tx, id, rowId))) throw invalidPhoto();
  }
}

/**
 * Deletes the rows of photos their owner let go of. Returns the ids whose files the caller
 * must remove with `removeFiles` once its transaction has committed.
 */
export async function deleteUploadRows(tx: Db, tenantId: string, ids: (string | null)[]): Promise<string[]> {
  const wanted = ids.filter((id): id is string => !!id);
  if (wanted.length === 0) return [];
  const rows = await tx
    .delete(uploads)
    .where(and(eq(uploads.tenantId, tenantId), inArray(uploads.id, wanted)))
    .returning({ id: uploads.id });
  return rows.map((row) => row.id);
}

/** Undoes an upload that never got attached. Only its author can, and only while unused. */
export async function discardUpload(db: Db, tenantId: string, userId: string, id: string): Promise<boolean> {
  const removed = await db.transaction(async (tx) => {
    const own = and(byId(tenantId, id), eq(uploads.createdBy, userId));
    const [row] = await tx.select({ id: uploads.id }).from(uploads).where(own).for('update');
    if (!row || (await isInUse(tx, id))) return [];
    return deleteUploadRows(tx, tenantId, [id]);
  });
  await removeFiles(removed);
  return removed.length > 0;
}
