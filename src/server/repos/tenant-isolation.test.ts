import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createTenantWithUser, createTestDb } from '../testing/db';
import { createInventoryItem, deleteInventoryItem, listInventory, updateInventoryItem } from './inventory';
import { createMeal, deleteMeal, listMeals, updateMeal } from './meals';
import { listMembers } from './members';
import { addShoppingItems, deleteShoppingItem, listShopping, updateShoppingItem } from './shopping';

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let a: { tenantId: string; userId: string };
let b: { tenantId: string; userId: string };

beforeAll(async () => {
  ctx = await createTestDb();
});
afterAll(async () => {
  await ctx.client.close();
});
beforeEach(async () => {
  a = await createTenantWithUser(ctx.db, 'A');
  b = await createTenantWithUser(ctx.db, 'B');
});

const meal = {
  name: 'Lentejas',
  ingredients: ['lentejas'],
  preparation: null,
  date: '2026-03-10',
  meal_type_id: 2,
  responsible_id: null,
};

describe('meals', () => {
  it('keeps another tenant from listing, updating or deleting a meal', async () => {
    const created = await createMeal(ctx.db, a.tenantId, meal);
    const range = ['2026-03-01', '2026-03-31'] as const;

    expect(await listMeals(ctx.db, b.tenantId, ...range)).toEqual([]);
    expect(await updateMeal(ctx.db, b.tenantId, created.id, { ...meal, name: 'Robada' })).toBeNull();
    expect(await deleteMeal(ctx.db, b.tenantId, created.id)).toBe(false);
    expect(await listMeals(ctx.db, a.tenantId, ...range)).toEqual([created]);
  });

  it('rejects a responsible user of another tenant on create and on update', async () => {
    const foreign = { ...meal, responsible_id: b.userId };
    const rejected = { code: 'INVALID_RESPONSIBLE', status: 400 };

    await expect(createMeal(ctx.db, a.tenantId, foreign)).rejects.toMatchObject(rejected);
    const created = await createMeal(ctx.db, a.tenantId, { ...meal, responsible_id: a.userId });
    await expect(updateMeal(ctx.db, a.tenantId, created.id, foreign)).rejects.toMatchObject(rejected);
  });

  it('rejects an unknown meal type', async () => {
    await expect(createMeal(ctx.db, a.tenantId, { ...meal, meal_type_id: 99 })).rejects.toMatchObject({
      code: 'INVALID_MEAL_TYPE',
    });
  });
});

describe('inventory', () => {
  it('keeps another tenant from listing, updating or deleting an item', async () => {
    const input = { ingredient_name: 'Arroz', quantity: 2, unit: 'kg' };
    const item = await createInventoryItem(ctx.db, a.tenantId, input);

    expect(await listInventory(ctx.db, b.tenantId)).toEqual([]);
    expect(await updateInventoryItem(ctx.db, b.tenantId, item.id, { ...input, quantity: 0 })).toBeNull();
    expect(await deleteInventoryItem(ctx.db, b.tenantId, item.id)).toBe(false);
    expect(await listInventory(ctx.db, a.tenantId)).toEqual([item]);
  });
});

describe('shopping list', () => {
  it('keeps another tenant from listing, updating or deleting an item', async () => {
    const [item] = await addShoppingItems(ctx.db, a.tenantId, [
      { ingredient_name: 'Pan', quantity: 1, unit: 'unidades', store_id: null, notes: '', date: null },
    ]);

    expect(await listShopping(ctx.db, b.tenantId)).toEqual([]);
    expect(await updateShoppingItem(ctx.db, b.tenantId, item.id, { purchased: true })).toBeNull();
    expect(await deleteShoppingItem(ctx.db, b.tenantId, item.id)).toBe(false);
    expect(await listShopping(ctx.db, a.tenantId)).toEqual([item]);
  });
});

describe('members', () => {
  it('lists only the own tenant, without emails or password hashes', async () => {
    const members = await listMembers(ctx.db, a.tenantId);

    expect(members).toEqual([{ id: a.userId, full_name: 'A', created_at: expect.any(String) }]);
  });
});
