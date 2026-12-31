import { and, asc, eq, inArray } from 'drizzle-orm';
import type { StoreColor } from '../../lib/stores';
import type { Db } from '../db/client';
import { stores } from '../db/schema';
import { AppError } from '../errors';

export interface StoreInput {
  name: string;
  color: StoreColor;
}

const toStore = (row: typeof stores.$inferSelect) => ({ id: row.id, name: row.name, color: row.color });

const byId = (tenantId: string, id: number) => and(eq(stores.tenantId, tenantId), eq(stores.id, id));

// Drizzle wraps the driver error, so the Postgres code sits on the cause.
const isDuplicate = (error: unknown) =>
  [error, (error as { cause?: unknown })?.cause].some((e) => (e as { code?: unknown })?.code === '23505');

async function rejectDuplicate<T>(query: PromiseLike<T>): Promise<T> {
  try {
    return await query;
  } catch (error) {
    if (isDuplicate(error)) throw new AppError(409, 'STORE_TAKEN', 'Ya tienes una tienda con ese nombre');
    throw error;
  }
}

/** Rejects any store id that is not one of the tenant's. Null and undefined mean "no store" or "unchanged". */
export async function assertOwnStores(db: Db, tenantId: string, ids: (number | null | undefined)[]) {
  const wanted = [...new Set(ids.filter((id): id is number => typeof id === 'number'))];
  if (wanted.length === 0) return;
  const found = await db
    .select({ id: stores.id })
    .from(stores)
    .where(and(eq(stores.tenantId, tenantId), inArray(stores.id, wanted)));
  if (found.length !== wanted.length) throw new AppError(400, 'INVALID_STORE', 'Tienda no válida');
}

export async function listStores(db: Db, tenantId: string) {
  const rows = await db.select().from(stores).where(eq(stores.tenantId, tenantId)).orderBy(asc(stores.name), asc(stores.id));
  return rows.map(toStore);
}

export async function createStore(db: Db, tenantId: string, input: StoreInput) {
  const [row] = await rejectDuplicate(
    db
      .insert(stores)
      .values({ tenantId, name: input.name, color: input.color })
      .returning()
  );
  return toStore(row);
}

export async function updateStore(db: Db, tenantId: string, id: number, patch: Partial<StoreInput>) {
  const [row] = await rejectDuplicate(
    db.update(stores).set({ name: patch.name, color: patch.color }).where(byId(tenantId, id)).returning()
  );
  return row ? toStore(row) : null;
}

/** Its items stay on the list without a store (the foreign key sets them to null). */
export async function deleteStore(db: Db, tenantId: string, id: number): Promise<boolean> {
  const rows = await db.delete(stores).where(byId(tenantId, id)).returning({ id: stores.id });
  return rows.length > 0;
}
