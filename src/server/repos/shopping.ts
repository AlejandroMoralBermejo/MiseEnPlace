import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { planPurchase } from '../../lib/purchase';
import type { Db } from '../db/client';
import { inventory, shoppingList } from '../db/schema';
import { toInventoryItem } from './inventory';
import { assertOwnStores } from './stores';
import { assertAttachable, deleteUploadRows } from './uploads';
import { removeFiles } from '../storage/uploads';

export interface ShoppingInput {
  ingredient_name: string;
  quantity: number;
  unit: string;
  store_id: number | null;
  notes: string;
  date: string | null;
  /** An upload of the same tenant that no other item uses. */
  photo_id?: string | null;
}

export type ShoppingPatch = Partial<Omit<ShoppingInput, 'date'> & { purchased: boolean }>;

function toShoppingItem(row: typeof shoppingList.$inferSelect) {
  return {
    id: row.id,
    ingredient_name: row.ingredientName,
    quantity: row.quantity,
    unit: row.unit,
    store_id: row.storeId,
    notes: row.notes,
    purchased: row.purchased,
    date: row.date,
    photo_id: row.photoId,
    created_at: row.createdAt.toISOString(),
  };
}

const byId = (tenantId: string, id: number) => and(eq(shoppingList.tenantId, tenantId), eq(shoppingList.id, id));

const purchasedOf = (tenantId: string) =>
  and(eq(shoppingList.tenantId, tenantId), eq(shoppingList.purchased, true));

export async function listShopping(db: Db, tenantId: string, purchased?: boolean) {
  const rows = await db
    .select()
    .from(shoppingList)
    .where(
      and(
        eq(shoppingList.tenantId, tenantId),
        purchased === undefined ? undefined : eq(shoppingList.purchased, purchased)
      )
    )
    .orderBy(desc(shoppingList.createdAt), desc(shoppingList.id));
  return rows.map(toShoppingItem);
}

export async function addShoppingItems(db: Db, tenantId: string, items: ShoppingInput[]) {
  await assertOwnStores(
    db,
    tenantId,
    items.map((item) => item.store_id)
  );
  return db.transaction(async (tx) => {
    await assertAttachable(
      tx,
      tenantId,
      items.map((item) => item.photo_id)
    );
    const rows = await tx
      .insert(shoppingList)
      .values(
        items.map((item) => ({
          tenantId,
          ingredientName: item.ingredient_name,
          quantity: item.quantity,
          unit: item.unit,
          storeId: item.store_id,
          notes: item.notes,
          date: item.date,
          photoId: item.photo_id,
        }))
      )
      .returning();
    return rows.map(toShoppingItem);
  });
}

export async function updateShoppingItem(db: Db, tenantId: string, id: number, patch: ShoppingPatch) {
  await assertOwnStores(db, tenantId, [patch.store_id]);
  const { item, removed } = await db.transaction(async (tx) => {
    const [current] = await tx
      .select({ photoId: shoppingList.photoId })
      .from(shoppingList)
      .where(byId(tenantId, id))
      .for('update');
    if (!current) return { item: null, removed: [] };

    await assertAttachable(tx, tenantId, [patch.photo_id], id);
    const [row] = await tx
      .update(shoppingList)
      .set({
        ingredientName: patch.ingredient_name,
        quantity: patch.quantity,
        unit: patch.unit,
        storeId: patch.store_id,
        notes: patch.notes,
        purchased: patch.purchased,
        photoId: patch.photo_id,
      })
      .where(byId(tenantId, id))
      .returning();
    const replaced = patch.photo_id !== undefined && patch.photo_id !== current.photoId;
    return { item: toShoppingItem(row), removed: replaced ? await deleteUploadRows(tx, tenantId, [current.photoId]) : [] };
  });
  await removeFiles(removed);
  return item;
}

/** Deletes the matching items with their photos; the files go once the rows are committed. */
async function deleteItems(db: Db, tenantId: string, where: ReturnType<typeof and>): Promise<number> {
  const { count, removed } = await db.transaction(async (tx) => {
    const rows = await tx.delete(shoppingList).where(where).returning({ photoId: shoppingList.photoId });
    const photos = rows.map((row) => row.photoId);
    return { count: rows.length, removed: await deleteUploadRows(tx, tenantId, photos) };
  });
  await removeFiles(removed);
  return count;
}

export async function deleteShoppingItem(db: Db, tenantId: string, id: number): Promise<boolean> {
  return (await deleteItems(db, tenantId, byId(tenantId, id))) > 0;
}

const byIds = (tenantId: string, ids: number[]) =>
  and(eq(shoppingList.tenantId, tenantId), inArray(shoppingList.id, ids));

/** Ids that are unknown or belong to another tenant are ignored; returns how many rows changed. */
export async function purchaseShoppingItems(db: Db, tenantId: string, ids: number[]): Promise<number> {
  const rows = await db
    .update(shoppingList)
    .set({ purchased: true })
    .where(byIds(tenantId, ids))
    .returning({ id: shoppingList.id });
  return rows.length;
}

export async function deleteShoppingItems(db: Db, tenantId: string, ids: number[]): Promise<number> {
  return deleteItems(db, tenantId, byIds(tenantId, ids));
}

export async function deletePurchased(db: Db, tenantId: string): Promise<number> {
  return deleteItems(db, tenantId, purchasedOf(tenantId));
}

/** Moves every purchased item of the tenant into its inventory, all or nothing. Photos are not kept. */
export async function movePurchasedToInventory(db: Db, tenantId: string): Promise<number> {
  const { count, removed } = await db.transaction(async (tx) => {
    // Serialises concurrent purchases of one tenant, which could otherwise insert duplicate rows.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${tenantId}))`);

    const items = await tx.select().from(shoppingList).where(purchasedOf(tenantId)).orderBy(asc(shoppingList.id)).for('update');
    if (items.length === 0) return { count: 0, removed: [] };

    const stock = (
      await tx.select().from(inventory).where(eq(inventory.tenantId, tenantId)).orderBy(asc(inventory.id)).for('update')
    ).map(toInventoryItem);

    for (const item of items) {
      const action = planPurchase(
        { ingredient_name: item.ingredientName, quantity: item.quantity, unit: item.unit },
        stock
      );
      if (action.kind === 'update') {
        await tx
          .update(inventory)
          .set({ quantity: action.quantity, updatedAt: new Date() })
          .where(and(eq(inventory.tenantId, tenantId), eq(inventory.id, action.id)));
        const row = stock.find((candidate) => candidate.id === action.id);
        if (row) row.quantity = action.quantity;
      } else {
        const [row] = await tx
          .insert(inventory)
          .values({
            tenantId,
            ingredientName: action.ingredient_name,
            quantity: action.quantity,
            unit: action.unit,
          })
          .returning();
        stock.push(toInventoryItem(row));
      }
    }

    await tx.delete(shoppingList).where(
      byIds(
        tenantId,
        items.map((item) => item.id)
      )
    );
    const photos = items.map((item) => item.photoId);
    return { count: items.length, removed: await deleteUploadRows(tx, tenantId, photos) };
  });
  await removeFiles(removed);
  return count;
}
