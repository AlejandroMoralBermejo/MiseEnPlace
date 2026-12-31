import { and, asc, desc, eq, inArray, sql } from 'drizzle-orm';
import { planPurchase } from '../../lib/purchase';
import type { Db } from '../db/client';
import { inventory, shoppingList } from '../db/schema';
import { toInventoryItem } from './inventory';

export interface ShoppingInput {
  ingredient_name: string;
  quantity: number;
  unit: string;
  store: string;
  notes: string;
  date: string | null;
}

export type ShoppingPatch = Partial<Omit<ShoppingInput, 'date'> & { purchased: boolean }>;

function toShoppingItem(row: typeof shoppingList.$inferSelect) {
  return {
    id: row.id,
    ingredient_name: row.ingredientName,
    quantity: row.quantity,
    unit: row.unit,
    store: row.store,
    notes: row.notes,
    purchased: row.purchased,
    date: row.date,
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
  const rows = await db
    .insert(shoppingList)
    .values(
      items.map((item) => ({
        tenantId,
        ingredientName: item.ingredient_name,
        quantity: item.quantity,
        unit: item.unit,
        store: item.store,
        notes: item.notes,
        date: item.date,
      }))
    )
    .returning();
  return rows.map(toShoppingItem);
}

export async function updateShoppingItem(db: Db, tenantId: string, id: number, patch: ShoppingPatch) {
  const [row] = await db
    .update(shoppingList)
    .set({
      ingredientName: patch.ingredient_name,
      quantity: patch.quantity,
      unit: patch.unit,
      store: patch.store,
      notes: patch.notes,
      purchased: patch.purchased,
    })
    .where(byId(tenantId, id))
    .returning();
  return row ? toShoppingItem(row) : null;
}

export async function deleteShoppingItem(db: Db, tenantId: string, id: number): Promise<boolean> {
  const rows = await db.delete(shoppingList).where(byId(tenantId, id)).returning({ id: shoppingList.id });
  return rows.length > 0;
}

export async function deletePurchased(db: Db, tenantId: string): Promise<number> {
  const rows = await db.delete(shoppingList).where(purchasedOf(tenantId)).returning({ id: shoppingList.id });
  return rows.length;
}

/** Moves every purchased item of the tenant into its inventory, all or nothing. */
export async function movePurchasedToInventory(db: Db, tenantId: string): Promise<number> {
  return db.transaction(async (tx) => {
    // Serialises concurrent purchases of one tenant, which could otherwise insert duplicate rows.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${tenantId}))`);

    const items = await tx.select().from(shoppingList).where(purchasedOf(tenantId)).orderBy(asc(shoppingList.id)).for('update');
    if (items.length === 0) return 0;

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
      and(
        eq(shoppingList.tenantId, tenantId),
        inArray(
          shoppingList.id,
          items.map((item) => item.id)
        )
      )
    );
    return items.length;
  });
}
