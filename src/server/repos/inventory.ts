import { and, asc, eq } from 'drizzle-orm';
import type { Db } from '../db/client';
import { inventory } from '../db/schema';

export interface InventoryInput {
  ingredient_name: string;
  quantity: number;
  unit: string;
  min_quantity?: number | null;
}

export function toInventoryItem(row: typeof inventory.$inferSelect) {
  return {
    id: row.id,
    ingredient_name: row.ingredientName,
    quantity: row.quantity,
    unit: row.unit,
    min_quantity: row.minQuantity,
    updated_at: row.updatedAt.toISOString(),
  };
}

const toValues = (input: InventoryInput) => ({
  ingredientName: input.ingredient_name,
  quantity: input.quantity,
  unit: input.unit,
  // Drizzle skips undefined: an update leaves the column alone and an insert gets null.
  minQuantity: input.min_quantity,
});

const byId = (tenantId: string, id: number) => and(eq(inventory.tenantId, tenantId), eq(inventory.id, id));

export async function listInventory(db: Db, tenantId: string) {
  const rows = await db
    .select()
    .from(inventory)
    .where(eq(inventory.tenantId, tenantId))
    .orderBy(asc(inventory.ingredientName), asc(inventory.id));
  return rows.map(toInventoryItem);
}

export async function createInventoryItem(db: Db, tenantId: string, input: InventoryInput) {
  const [row] = await db
    .insert(inventory)
    .values({ ...toValues(input), tenantId })
    .returning();
  return toInventoryItem(row);
}

export async function updateInventoryItem(db: Db, tenantId: string, id: number, input: InventoryInput) {
  const [row] = await db
    .update(inventory)
    .set({ ...toValues(input), updatedAt: new Date() })
    .where(byId(tenantId, id))
    .returning();
  return row ? toInventoryItem(row) : null;
}

export async function deleteInventoryItem(db: Db, tenantId: string, id: number): Promise<boolean> {
  const rows = await db.delete(inventory).where(byId(tenantId, id)).returning({ id: inventory.id });
  return rows.length > 0;
}
