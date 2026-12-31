import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { STORE_COLOR_VALUES } from '../../lib/stores';
import { shoppingBulkSchema, shoppingPatchSchema, storeCreateSchema, storePatchSchema } from '../http/schemas';
import { createTenantWithUser, createTestDb } from '../testing/db';
import { addShoppingItems, deleteShoppingItems, listShopping, purchaseShoppingItems, updateShoppingItem } from './shopping';
import { createStore, deleteStore, listStores, updateStore } from './stores';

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

const fruit = { name: 'Frutería', color: '#17703F' } as const;
const row = (ingredient_name: string, store_id: number | null = null) => ({
  ingredient_name,
  quantity: 1,
  unit: 'kg',
  store_id,
  notes: '',
  date: null,
});
const invalidStore = { code: 'INVALID_STORE', status: 400 };

describe('stores', () => {
  it('has a name unique per tenant, ignoring case', async () => {
    await createStore(ctx.db, a, fruit);
    const other = await createStore(ctx.db, a, { ...fruit, name: 'Mercado' });
    const taken = { code: 'STORE_TAKEN', status: 409 };

    await expect(createStore(ctx.db, a, { ...fruit, name: 'FRUTERÍA' })).rejects.toMatchObject(taken);
    await expect(updateStore(ctx.db, a, other.id, { name: 'frutería' })).rejects.toMatchObject(taken);
    await expect(createStore(ctx.db, b, fruit)).resolves.toMatchObject(fruit);
  });

  it('saves every palette colour, so the database constraint matches the palette', async () => {
    for (const [i, color] of STORE_COLOR_VALUES.entries()) {
      await expect(createStore(ctx.db, a, { name: `Tienda ${i}`, color })).resolves.toMatchObject({ color });
    }
  });

  it('keeps another tenant from listing, updating or deleting a store', async () => {
    const store = await createStore(ctx.db, a, fruit);

    expect(await listStores(ctx.db, b)).toEqual([]);
    expect(await updateStore(ctx.db, b, store.id, { name: 'Robada' })).toBeNull();
    expect(await deleteStore(ctx.db, b, store.id)).toBe(false);
    expect(await listStores(ctx.db, a)).toEqual([store]);
  });

  it('rejects the store of another tenant on item create and update', async () => {
    const foreign = await createStore(ctx.db, b, fruit);

    await expect(addShoppingItems(ctx.db, a, [row('Pan'), row('Uvas', foreign.id)])).rejects.toMatchObject(invalidStore);
    expect(await listShopping(ctx.db, a)).toEqual([]);
    const [item] = await addShoppingItems(ctx.db, a, [row('Pan')]);
    await expect(updateShoppingItem(ctx.db, a, item.id, { store_id: foreign.id })).rejects.toMatchObject(invalidStore);
  });

  it('leaves its items without a store when deleted', async () => {
    const store = await createStore(ctx.db, a, fruit);
    await addShoppingItems(ctx.db, a, [row('Uvas', store.id)]);

    expect(await deleteStore(ctx.db, a, store.id)).toBe(true);

    expect((await listShopping(ctx.db, a)).map((i) => [i.ingredient_name, i.store_id])).toEqual([['Uvas', null]]);
  });
});

describe('bulk actions', () => {
  it('purchases and deletes only the items of the tenant', async () => {
    const [mine, kept] = await addShoppingItems(ctx.db, a, [row('Pan'), row('Sal')]);
    const [theirs] = await addShoppingItems(ctx.db, b, [row('Leche')]);

    expect(await purchaseShoppingItems(ctx.db, a, [mine.id, theirs.id])).toBe(1);
    expect((await listShopping(ctx.db, b))[0].purchased).toBe(false);
    expect(await deleteShoppingItems(ctx.db, a, [mine.id, theirs.id])).toBe(1);
    expect(await listShopping(ctx.db, a)).toEqual([kept]);
    expect(await listShopping(ctx.db, b)).toEqual([theirs]);
  });
});

describe('validation', () => {
  it('accepts only palette colours and a non-empty name', () => {
    expect(storeCreateSchema.safeParse(fruit).success).toBe(true);
    expect(storeCreateSchema.safeParse({ ...fruit, color: '#000000' }).success).toBe(false);
    expect(storeCreateSchema.safeParse({ ...fruit, name: '   ' }).success).toBe(false);
    expect(storePatchSchema.safeParse({}).success).toBe(false);
  });

  it('bounds the ids of a bulk request', () => {
    const parse = (ids: number[]) => shoppingBulkSchema.safeParse({ action: 'delete', ids }).success;
    expect(parse([1])).toBe(true);
    expect(parse([])).toBe(false);
    expect(parse(Array.from({ length: 501 }, (_, i) => i + 1))).toBe(false);
  });

  it('changes only the store when a patch names only the store', () => {
    expect(shoppingPatchSchema.parse({ store_id: null })).toEqual({ store_id: null });
  });
});
