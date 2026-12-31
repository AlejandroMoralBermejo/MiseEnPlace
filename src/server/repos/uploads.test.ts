import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { tenants, uploads } from '../db/schema';
import { detectImageMime } from '../storage/image-type';
import { readUpload, removeFiles } from '../storage/uploads';
import { createTenantWithUser, createTestDb } from '../testing/db';
import {
  addShoppingItems,
  deletePurchased,
  deleteShoppingItem,
  deleteShoppingItems,
  listShopping,
  movePurchasedToInventory,
  updateShoppingItem,
} from './shopping';
import { createUpload, discardUpload, getUpload } from './uploads';

const JPEG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let dir: string;
let a: { tenantId: string; userId: string };
let b: { tenantId: string; userId: string };

beforeAll(async () => {
  ctx = await createTestDb();
  dir = await mkdtemp(join(tmpdir(), 'uploads-'));
  vi.stubEnv('UPLOAD_DIR', dir);
});
afterAll(async () => {
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
  await ctx.client.close();
});
beforeEach(async () => {
  a = await createTenantWithUser(ctx.db, 'A');
  b = await createTenantWithUser(ctx.db, 'B');
});

const upload = async (owner = a) => (await createUpload(ctx.db, owner.tenantId, owner.userId, JPEG)).id;

const item = (photo_id: string | null = null) => ({
  ingredient_name: 'Detergente',
  quantity: 1,
  unit: 'unidades',
  store_id: null,
  notes: '',
  date: null,
  photo_id,
});

const add = async (photoId: string | null, tenantId = a.tenantId) =>
  (await addShoppingItems(ctx.db, tenantId, [item(photoId)]))[0];

/** Both the row and the file. */
async function exists(id: string) {
  const [row] = await ctx.db.select().from(uploads).where(eq(uploads.id, id));
  const file = await readUpload(id);
  expect(!!file).toBe(!!row);
  return !!row;
}

describe('detectImageMime', () => {
  const bytes = (text: string) => new Uint8Array([...text].map((c) => c.charCodeAt(0)));

  it.each([
    ['image/jpeg', JPEG],
    ['image/png', new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0])],
    ['image/webp', bytes('RIFF\x01\x02\x03\x04WEBPVP8 ')],
  ])('recognises %s', (mime, content) => {
    expect(detectImageMime(content)).toBe(mime);
  });

  it.each([
    ['nothing', bytes('')],
    ['a truncated signature', new Uint8Array([0xff, 0xd8])],
    ['SVG', bytes('<svg xmlns="http://www.w3.org/2000/svg"/>')],
    ['HTML', bytes('<!doctype html>')],
    ['GIF', bytes('GIF89a')],
    ['another RIFF format', bytes('RIFF\x01\x02\x03\x04WAVEfmt ')],
  ])('rejects %s', (_label, content) => {
    expect(detectImageMime(content)).toBeNull();
  });
});

describe('uploads', () => {
  it('stores a file named after its id and refuses anything that is not an image', async () => {
    const id = await upload();

    expect(await readdir(dir)).toContain(id);
    expect(await getUpload(ctx.db, a.tenantId, id)).toEqual({ id, mime: 'image/jpeg' });
    await expect(createUpload(ctx.db, a.tenantId, a.userId, new TextEncoder().encode('<svg/>'))).rejects.toMatchObject({
      status: 415,
    });
  });

  it('never builds a path from anything but an id', async () => {
    await expect(readUpload('../../etc/passwd')).rejects.toThrow('Invalid upload id');
    vi.spyOn(console, 'error').mockImplementationOnce(() => {});
    await expect(removeFiles(['../x'])).resolves.toBeUndefined();
  });

  it('keeps another tenant from reading, discarding or attaching it', async () => {
    const id = await upload();
    const invalid = { code: 'INVALID_PHOTO', status: 400 };
    const theirs = await add(null, b.tenantId);

    expect(await getUpload(ctx.db, b.tenantId, id)).toBeNull();
    expect(await discardUpload(ctx.db, b.tenantId, b.userId, id)).toBe(false);
    await expect(add(id, b.tenantId)).rejects.toMatchObject(invalid);
    await expect(updateShoppingItem(ctx.db, b.tenantId, theirs.id, { photo_id: id })).rejects.toMatchObject(invalid);
    expect(await exists(id)).toBe(true);
  });

  it('gives each upload to one item only', async () => {
    const id = await upload();
    const first = await add(id);
    const second = await add(null);

    await expect(add(id)).rejects.toMatchObject({ code: 'INVALID_PHOTO' });
    await expect(updateShoppingItem(ctx.db, a.tenantId, second.id, { photo_id: id })).rejects.toMatchObject({
      code: 'INVALID_PHOTO',
    });
    const other = await upload();
    await expect(addShoppingItems(ctx.db, a.tenantId, [item(other), item(other)])).rejects.toMatchObject({
      code: 'INVALID_PHOTO',
    });
    // Sending the photo it already has is not a second use.
    expect(await updateShoppingItem(ctx.db, a.tenantId, first.id, { photo_id: id })).toMatchObject({ photo_id: id });
  });

  it('can be discarded by its author while nothing uses it', async () => {
    const unused = await upload();
    const attached = await upload();
    await add(attached);

    expect(await discardUpload(ctx.db, a.tenantId, b.userId, unused)).toBe(false);
    expect(await discardUpload(ctx.db, a.tenantId, a.userId, attached)).toBe(false);
    expect(await discardUpload(ctx.db, a.tenantId, a.userId, unused)).toBe(true);
    expect(await exists(unused)).toBe(false);
    expect(await exists(attached)).toBe(true);
  });
});

describe('photo lifecycle', () => {
  it('keeps the photo on other edits and drops it when replaced or removed', async () => {
    const first = await upload();
    const second = await upload();
    const added = await add(first);

    await updateShoppingItem(ctx.db, a.tenantId, added.id, { purchased: true });
    expect(await exists(first)).toBe(true);

    await updateShoppingItem(ctx.db, a.tenantId, added.id, { photo_id: second });
    expect(await exists(first)).toBe(false);
    expect(await exists(second)).toBe(true);

    await updateShoppingItem(ctx.db, a.tenantId, added.id, { photo_id: null });
    expect(await exists(second)).toBe(false);
  });

  it.each([
    ['single delete', (id: number) => deleteShoppingItem(ctx.db, a.tenantId, id)],
    ['bulk delete', (id: number) => deleteShoppingItems(ctx.db, a.tenantId, [id])],
    ['clearing the purchased', () => deletePurchased(ctx.db, a.tenantId)],
    ['moving to the inventory', () => movePurchasedToInventory(ctx.db, a.tenantId)],
  ])('removes the photo on %s', async (_label, remove) => {
    const id = await upload();
    const added = await add(id);
    await updateShoppingItem(ctx.db, a.tenantId, added.id, { purchased: true });

    await remove(added.id);

    expect(await listShopping(ctx.db, a.tenantId)).toEqual([]);
    expect(await exists(id)).toBe(false);
  });

  it('cascades the rows with the tenant', async () => {
    const id = await upload();
    await add(id);

    await ctx.db.delete(tenants).where(eq(tenants.id, a.tenantId));

    expect(await ctx.db.select().from(uploads).where(eq(uploads.id, id))).toEqual([]);
  });
});
