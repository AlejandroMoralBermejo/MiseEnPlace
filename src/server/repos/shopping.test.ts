import { sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTenantWithUser, createTestDb } from '../testing/db';
import { createInventoryItem, listInventory } from './inventory';
import { addShoppingItems, deletePurchased, listShopping, movePurchasedToInventory, updateShoppingItem } from './shopping';

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let a: string;
let b: string;

beforeAll(async () => {
  ctx = await createTestDb();
});
afterAll(async () => {
  await ctx.client.close();
});
beforeEach(async () => {
  a = (await createTenantWithUser(ctx.db, 'A')).tenantId;
  b = (await createTenantWithUser(ctx.db, 'B')).tenantId;
});

async function addPurchased(tenantId: string, ...items: [string, number, string][]) {
  const added = await addShoppingItems(
    ctx.db,
    tenantId,
    items.map(([ingredient_name, quantity, unit]) => ({
      ingredient_name,
      quantity,
      unit,
      store_id: null,
      notes: '',
      date: null,
    }))
  );
  for (const item of added) await updateShoppingItem(ctx.db, tenantId, item.id, { purchased: true });
}

const stock = async (tenantId: string) =>
  (await listInventory(ctx.db, tenantId)).map((i) => [i.ingredient_name, i.quantity, i.unit]);

const names = async (tenantId: string) => (await listShopping(ctx.db, tenantId)).map((i) => i.ingredient_name).sort();

describe('movePurchasedToInventory', () => {
  it('merges by name and unit, inserts the rest and leaves other tenants alone', async () => {
    await createInventoryItem(ctx.db, a, { ingredient_name: 'Arroz', quantity: 1, unit: 'kg' });
    await createInventoryItem(ctx.db, b, { ingredient_name: 'Arroz', quantity: 7, unit: 'kg' });
    await addPurchased(a, ['arroz', 2, 'kg'], ['Huevos', 6, 'unidades'], ['huevos', 6, 'unidades']);
    await addPurchased(b, ['Leche', 1, 'l']);
    await addShoppingItems(ctx.db, a, [
      { ingredient_name: 'Sal', quantity: 1, unit: 'kg', store_id: null, notes: '', date: null },
    ]);

    expect(await movePurchasedToInventory(ctx.db, a)).toBe(3);

    expect(await stock(a)).toEqual([
      ['Arroz', 3, 'kg'],
      ['Huevos', 12, 'unidades'],
    ]);
    expect(await names(a)).toEqual(['Sal']);
    expect(await stock(b)).toEqual([['Arroz', 7, 'kg']]);
    expect(await names(b)).toEqual(['Leche']);
  });

  it('changes nothing when one item fails', async () => {
    await ctx.db.execute(sql`
      create or replace function reject_boom() returns trigger language plpgsql
      as $$ begin raise exception 'boom'; end $$`);
    await ctx.db.execute(sql`
      create or replace trigger reject_boom before insert on inventory
      for each row when (new.ingredient_name = 'boom') execute function reject_boom()`);
    await createInventoryItem(ctx.db, a, { ingredient_name: 'Arroz', quantity: 1, unit: 'kg' });
    await addPurchased(a, ['Arroz', 2, 'kg'], ['boom', 1, 'kg']);

    await expect(movePurchasedToInventory(ctx.db, a)).rejects.toThrow();

    expect(await stock(a)).toEqual([['Arroz', 1, 'kg']]);
    expect(await names(a)).toEqual(['Arroz', 'boom']);
  });
});

describe('deletePurchased', () => {
  it('removes only the purchased items of its tenant', async () => {
    await addPurchased(a, ['Pan', 1, 'unidades']);
    await addPurchased(b, ['Leche', 1, 'l']);
    await addShoppingItems(ctx.db, a, [
      { ingredient_name: 'Sal', quantity: 1, unit: 'kg', store_id: null, notes: '', date: null },
    ]);

    expect(await deletePurchased(ctx.db, a)).toBe(1);

    expect(await names(a)).toEqual(['Sal']);
    expect(await names(b)).toEqual(['Leche']);
  });
});
