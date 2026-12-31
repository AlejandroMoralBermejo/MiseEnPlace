import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { inventorySchema } from '../http/schemas';
import { createTenantWithUser, createTestDb } from '../testing/db';
import { createInventoryItem, listInventory, updateInventoryItem } from './inventory';
import { addShoppingItems, listShopping, movePurchasedToInventory, updateShoppingItem } from './shopping';

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let tenant: string;

beforeAll(async () => {
  ctx = await createTestDb();
});
afterAll(async () => {
  await ctx.client.close();
});
beforeEach(async () => {
  tenant = (await createTenantWithUser(ctx.db, 'A')).tenantId;
});

const rice = { ingredient_name: 'Arroz', quantity: 2, unit: 'kg' };
const minimums = async () => (await listInventory(ctx.db, tenant)).map((i) => [i.ingredient_name, i.min_quantity]);

describe('minimum quantity', () => {
  it('is kept when an update omits it and removed by null', async () => {
    const item = await createInventoryItem(ctx.db, tenant, { ...rice, min_quantity: 1 });

    await updateInventoryItem(ctx.db, tenant, item.id, { ...rice, quantity: 1 });
    expect(await minimums()).toEqual([['Arroz', 1]]);

    await updateInventoryItem(ctx.db, tenant, item.id, { ...rice, min_quantity: null });
    expect(await minimums()).toEqual([['Arroz', null]]);
  });

  it('survives a purchase into an existing row, and a new row has none', async () => {
    await createInventoryItem(ctx.db, tenant, { ...rice, min_quantity: 1 });
    await addShoppingItems(
      ctx.db,
      tenant,
      ['Arroz', 'Sal'].map((ingredient_name) => ({
        ingredient_name,
        quantity: 1,
        unit: 'kg',
        store_id: null,
        notes: '',
        date: null,
      }))
    );
    for (const item of await listShopping(ctx.db, tenant)) {
      await updateShoppingItem(ctx.db, tenant, item.id, { purchased: true });
    }

    await movePurchasedToInventory(ctx.db, tenant);

    expect(await minimums()).toEqual([
      ['Arroz', 1],
      ['Sal', null],
    ]);
  });

  it('accepts zero, null or nothing, but not a negative number', () => {
    const parse = (min_quantity: unknown) => inventorySchema.safeParse({ ...rice, min_quantity }).success;

    expect([0, 1.5, null, undefined].map(parse)).toEqual([true, true, true, true]);
    expect([-1, '1', NaN].map(parse)).toEqual([false, false, false]);
  });
});
