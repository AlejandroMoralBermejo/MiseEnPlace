import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { giftPicks, uploads, users } from '../db/schema';
import type { SessionUser } from '../auth/types';
import { createTestDb, createTenantWithUser } from '../testing/db';
import {
  createOccasion,
  createWish,
  deleteOccasion,
  deleteWish,
  derangement,
  drawOccasion,
  getMemberWishes,
  getOccasion,
  getOccasionWishes,
  getOverview,
  listMyWishes,
  pickWish,
  resetDraw,
  unpickWish,
  updateOccasion,
  updateWish,
  type WishInput,
} from './gifts';
import { removeMember } from './house';
import { addShoppingItems } from './shopping';
import { createUpload, discardUpload } from './uploads';

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let dir: string;

beforeAll(async () => {
  dir = await mkdtemp(join(tmpdir(), 'gifts-'));
  vi.stubEnv('UPLOAD_DIR', dir);
  ctx = await createTestDb();
});

afterAll(async () => {
  await ctx.client.close();
  vi.unstubAllEnvs();
  await rm(dir, { recursive: true, force: true });
});

const actorOf = (tenantId: string, id: string, role: 'owner' | 'member' = 'member'): SessionUser => ({
  id,
  tenant_id: tenantId,
  email: `${id}@example.test`,
  full_name: 'Persona',
  role,
});

/** A house with its owner and `extra` members. */
async function house(extra = 3) {
  const { tenantId, userId } = await createTenantWithUser(ctx.db, `casa ${crypto.randomUUID()}`);
  await ctx.db.update(users).set({ role: 'owner' }).where(eq(users.id, userId));
  const people = [actorOf(tenantId, userId, 'owner')];
  for (let i = 0; i < extra; i++) {
    const [row] = await ctx.db
      .insert(users)
      .values({ tenantId, email: `${crypto.randomUUID()}@example.test`, passwordHash: '!', fullName: 'Persona' })
      .returning();
    people.push(actorOf(tenantId, row.id));
  }
  return people;
}

const wish = (patch: Partial<WishInput> = {}): WishInput => ({
  kind: 'wanted',
  name: 'Auriculares',
  description: '',
  price: 25,
  url: null,
  ...patch,
});

const general = (name = 'Reyes') => ({ name, kind: 'general' as const, date: '2030-01-06' });

const code = (promise: Promise<unknown>) =>
  promise.then(
    () => 'ok',
    (error) => error.code as string
  );

describe('wish lists', () => {
  it('lets only the owner of a wish change or delete it', async () => {
    const [owner, ana, luis] = await house();
    const mine = await createWish(ctx.db, ana, wish());
    for (const other of [owner, luis]) {
      expect(await updateWish(ctx.db, other, mine.id, { name: 'x' })).toBeNull();
      expect(await deleteWish(ctx.db, other, mine.id)).toBe(false);
    }
    expect((await updateWish(ctx.db, ana, mine.id, { name: 'Cascos' }))?.name).toBe('Cascos');
    expect((await getMemberWishes(ctx.db, luis, ana.id))?.wanted).toHaveLength(1);
  });

  it('shows nothing about picks outside an occasion', async () => {
    const [, ana, luis, eva] = await house();
    const mine = await createWish(ctx.db, ana, wish());
    const occasion = await createOccasion(ctx.db, luis, general());
    await pickWish(ctx.db, luis, occasion.id, mine.id);
    for (const viewer of [ana, luis, eva]) {
      const list = await getMemberWishes(ctx.db, viewer, ana.id);
      expect(list?.wanted[0]).not.toHaveProperty('taken');
      expect(list?.wanted[0]).not.toHaveProperty('mine');
    }
  });
});

describe('secrecy towards the list owner', () => {
  it('gets identical answers whether a wish is taken or not', async () => {
    const [owner, ana, luis] = await house();
    const taken = await createWish(ctx.db, ana, wish({ name: 'uno' }));
    const free = await createWish(ctx.db, ana, wish({ name: 'uno' }));
    const occasion = await createOccasion(ctx.db, ana, general());
    await pickWish(ctx.db, luis, occasion.id, taken.id);

    const strip = <T extends { id?: string; created_at?: string }>(value: T) => ({ ...value, id: '', created_at: '' });
    const listed = await listMyWishes(ctx.db, ana);
    expect(listed.map(strip)).toEqual([strip(listed[0]), strip(listed[0])]);

    const overview = await getOverview(ctx.db, ana);
    expect(overview.occasions[0].my_picks).toBe(0);
    expect(overview.mine).toEqual({ wanted: 2, avoid: 0 });
    const detail = await getOccasion(ctx.db, ana, occasion.id);
    expect(detail?.people.map((p) => p.id)).not.toContain(ana.id);
    expect(detail?.people.every((p) => p.taken === 0)).toBe(true);
    expect(await code(getOccasionWishes(ctx.db, ana, occasion.id, ana.id))).toBe('NOT_YOUR_LIST');

    for (const id of [taken.id, free.id]) {
      expect(await code(pickWish(ctx.db, ana, occasion.id, id))).toBe('OWN_WISH');
      expect(await unpickWish(ctx.db, ana, id)).toBe(false);
      expect(await unpickWish(ctx.db, owner, id)).toBe(false);
    }
    const a = await updateWish(ctx.db, ana, taken.id, { price: 30 });
    const b = await updateWish(ctx.db, ana, free.id, { price: 30 });
    expect(strip(a!)).toEqual(strip(b!));
    // The pick survives the edit.
    expect((await getOccasionWishes(ctx.db, luis, occasion.id, ana.id))?.wanted[0].mine).toBe(true);
    expect(await deleteWish(ctx.db, ana, taken.id)).toBe(true);
    expect(await deleteWish(ctx.db, ana, free.id)).toBe(true);
    expect(await ctx.db.select().from(giftPicks).where(eq(giftPicks.wishId, taken.id))).toEqual([]);
  });
});

describe('who picked', () => {
  it('is known only to the picker, the house owner included', async () => {
    const [owner, ana, luis, eva] = await house();
    const mine = await createWish(ctx.db, ana, wish());
    const occasion = await createOccasion(ctx.db, owner, general());
    await pickWish(ctx.db, luis, occasion.id, mine.id);

    for (const [viewer, own] of [
      [owner, false],
      [eva, false],
      [luis, true],
    ] as const) {
      const list = await getOccasionWishes(ctx.db, viewer, occasion.id, ana.id);
      expect(list?.wanted[0]).toMatchObject({ taken: true, mine: own });
      const person = (await getOccasion(ctx.db, viewer, occasion.id))?.people.find((p) => p.id === ana.id);
      expect(person).toMatchObject({ taken: 1, my_picks: own ? ['Auriculares'] : [] });
      const everything = JSON.stringify([list, await getOccasion(ctx.db, viewer, occasion.id), await getOverview(ctx.db, viewer)]);
      if (!own) expect(everything).not.toContain('picker');
    }
    expect(await unpickWish(ctx.db, owner, mine.id)).toBe(false);
    expect(await unpickWish(ctx.db, eva, mine.id)).toBe(false);
    expect(await code(pickWish(ctx.db, eva, occasion.id, mine.id))).toBe('TAKEN');
    // Once in total, whichever the occasion; asking again for your own pick is harmless.
    const other = await createOccasion(ctx.db, eva, general('Navidad'));
    expect(await code(pickWish(ctx.db, eva, other.id, mine.id))).toBe('TAKEN');
    await pickWish(ctx.db, luis, occasion.id, mine.id);
    expect(await unpickWish(ctx.db, luis, mine.id)).toBe(true);
    expect((await getOccasionWishes(ctx.db, eva, occasion.id, ana.id))?.wanted[0].taken).toBe(false);
  });

  it('cannot include something to avoid', async () => {
    const [, ana, luis] = await house();
    const avoid = await createWish(ctx.db, ana, wish({ kind: 'avoid' }));
    const occasion = await createOccasion(ctx.db, luis, general());
    expect(await code(pickWish(ctx.db, luis, occasion.id, avoid.id))).toBe('NOT_PICKABLE');
    const list = await getOccasionWishes(ctx.db, luis, occasion.id, ana.id);
    expect(list?.avoid[0]).not.toHaveProperty('taken');
  });
});

describe('birthday', () => {
  it('tells the honoree the name and date and nothing else', async () => {
    const [owner, ana, luis] = await house();
    const mine = await createWish(ctx.db, ana, wish());
    const others = await createWish(ctx.db, luis, wish());
    const birthday = await createOccasion(ctx.db, owner, {
      name: 'Cumple',
      kind: 'birthday',
      date: '2030-03-14',
      honoree_id: ana.id,
    });
    await pickWish(ctx.db, luis, birthday.id, mine.id);

    const seen = await getOccasion(ctx.db, ana, birthday.id);
    expect(seen).toMatchObject({ name: 'Cumple', date: '2030-03-14', surprise: true, my_picks: 0, people: [] });
    expect((await getOverview(ctx.db, ana)).occasions[0]).toMatchObject({ surprise: true, my_picks: 0 });
    expect(await code(getOccasionWishes(ctx.db, ana, birthday.id, luis.id))).toBe('SURPRISE');
    expect(await code(getOccasionWishes(ctx.db, ana, birthday.id, ana.id))).toBe('SURPRISE');
    expect(await code(pickWish(ctx.db, ana, birthday.id, others.id))).toBe('SURPRISE');
    // The others only shop for the honoree here.
    expect(await code(pickWish(ctx.db, owner, birthday.id, others.id))).toBe('NOT_YOUR_LIST');
    expect((await getOccasion(ctx.db, luis, birthday.id))?.people.map((p) => p.id)).toEqual([ana.id]);
  });

  it('keeps kind and honoree fixed and goes away with the honoree', async () => {
    const [owner, ana] = await house();
    const birthday = await createOccasion(ctx.db, owner, {
      name: 'Cumple',
      kind: 'birthday',
      date: null,
      honoree_id: ana.id,
    });
    expect(await code(createOccasion(ctx.db, owner, { name: 'x', kind: 'birthday', date: null }))).toBe('NEED_HONOREE');
    await removeMember(ctx.db, owner, ana.id);
    expect(await getOccasion(ctx.db, owner, birthday.id)).toBeNull();
  });
});

describe('occasion permissions', () => {
  it('lets only its creator or the house owner change it, and releases picks on delete', async () => {
    const [owner, ana, luis] = await house();
    const mine = await createWish(ctx.db, luis, wish());
    const occasion = await createOccasion(ctx.db, ana, general());
    expect(await code(updateOccasion(ctx.db, luis, occasion.id, { name: 'x' }))).toBe('NOT_ALLOWED');
    expect(await code(deleteOccasion(ctx.db, luis, occasion.id))).toBe('NOT_ALLOWED');
    expect((await updateOccasion(ctx.db, owner, occasion.id, { name: 'Otra' }))?.name).toBe('Otra');
    await pickWish(ctx.db, ana, occasion.id, mine.id);
    expect(await deleteOccasion(ctx.db, ana, occasion.id)).toBe(true);
    expect(await ctx.db.select().from(giftPicks).where(eq(giftPicks.wishId, mine.id))).toEqual([]);
  });
});

describe('secret santa', () => {
  const santa = (ids: string[]) => ({
    name: 'Amigo invisible',
    kind: 'secret_santa' as const,
    date: null,
    participant_ids: ids,
  });

  it('never gives anyone to themselves', () => {
    for (let length = 2; length <= 8; length++) {
      for (let i = 0; i < 200; i++) {
        const result = derangement(length);
        expect(new Set(result).size).toBe(length);
        expect(result.some((value, at) => value === at)).toBe(false);
      }
    }
  });

  it('tells each participant only their own recipient', async () => {
    const [owner, ana, luis, eva] = await house();
    const players = [ana, luis, eva];
    for (const person of [owner, ...players]) await createWish(ctx.db, person, wish());
    const occasion = await createOccasion(ctx.db, ana, santa(players.map((p) => p.id)));
    expect(await code(createOccasion(ctx.db, ana, santa([ana.id, luis.id])))).toBe('NEED_PARTICIPANTS');
    expect(await code(drawOccasion(ctx.db, luis, occasion.id))).toBe('NOT_ALLOWED');

    // The creator and the house owner learn nothing from drawing.
    expect((await drawOccasion(ctx.db, owner, occasion.id))?.recipient_id).toBeNull();
    const recipients = new Map<string, string>();
    for (const player of players) {
      const detail = await getOccasion(ctx.db, player, occasion.id);
      const recipient = detail!.recipient_id!;
      expect(recipient).not.toBe(player.id);
      expect(detail!.people.map((p) => p.id)).toEqual([recipient]);
      recipients.set(player.id, recipient);

      const stranger = [owner, ...players].find((p) => p.id !== player.id && p.id !== recipient)!;
      expect(await code(getOccasionWishes(ctx.db, player, occasion.id, stranger.id))).toBe('NOT_YOUR_LIST');
      const theirs = (await getMemberWishes(ctx.db, player, stranger.id))!.wanted[0];
      expect(await code(pickWish(ctx.db, player, occasion.id, theirs.id))).toBe('NOT_YOUR_LIST');
    }
    expect(new Set(recipients.values()).size).toBe(3);
    const outsider = await getOccasion(ctx.db, owner, occasion.id);
    expect(outsider).toMatchObject({ drawn: true, recipient_id: null, people: [] });
    expect((await getOverview(ctx.db, owner)).occasions[0].recipient_id).toBeNull();

    const target = recipients.get(ana.id)!;
    const list = await getOccasionWishes(ctx.db, ana, occasion.id, target);
    await pickWish(ctx.db, ana, occasion.id, list!.wanted[0].id);

    expect(await code(drawOccasion(ctx.db, ana, occasion.id))).toBe('ALREADY_DRAWN');
    expect(await code(updateOccasion(ctx.db, ana, occasion.id, { participant_ids: [ana.id, luis.id, owner.id] }))).toBe(
      'DRAW_DONE'
    );
    // Sending the same people with a new name is not a change of participants.
    expect(
      await updateOccasion(ctx.db, ana, occasion.id, { name: 'AI', participant_ids: players.map((p) => p.id) })
    ).toMatchObject({ name: 'AI', drawn: true });

    await drawOccasion(ctx.db, ana, occasion.id, true);
    expect(await ctx.db.select().from(giftPicks).where(eq(giftPicks.occasionId, occasion.id))).toEqual([]);
    expect(await resetDraw(ctx.db, ana, occasion.id)).toMatchObject({ drawn: false, recipient_id: null });
    expect((await getOccasion(ctx.db, ana, occasion.id))?.people).toEqual([]);
  });

  it('cancels the draw when a participant leaves the house', async () => {
    const [owner, ana, luis, eva] = await house();
    const occasion = await createOccasion(ctx.db, ana, santa([owner.id, ana.id, luis.id, eva.id]));
    await drawOccasion(ctx.db, ana, occasion.id);
    await removeMember(ctx.db, owner, eva.id);
    const after = await getOccasion(ctx.db, ana, occasion.id);
    expect(after).toMatchObject({ drawn: false, recipient_id: null, people: [] });
    expect(after?.participant_ids).toHaveLength(3);
    expect((await drawOccasion(ctx.db, ana, occasion.id))?.drawn).toBe(true);
  });
});

describe('tenant isolation', () => {
  it('hides wishes, occasions and members of another house', async () => {
    const [owner, ana, luis] = await house();
    const [stranger] = await house();
    const mine = await createWish(ctx.db, ana, wish());
    const occasion = await createOccasion(ctx.db, ana, general());

    expect(await getMemberWishes(ctx.db, stranger, ana.id)).toBeNull();
    expect(await updateWish(ctx.db, stranger, mine.id, { name: 'x' })).toBeNull();
    expect(await deleteWish(ctx.db, stranger, mine.id)).toBe(false);
    expect(await getOccasion(ctx.db, stranger, occasion.id)).toBeNull();
    expect(await getOccasionWishes(ctx.db, stranger, occasion.id, ana.id)).toBeNull();
    expect(await updateOccasion(ctx.db, stranger, occasion.id, { name: 'x' })).toBeNull();
    expect(await deleteOccasion(ctx.db, stranger, occasion.id)).toBe(false);
    expect(await drawOccasion(ctx.db, stranger, occasion.id)).toBeNull();
    expect(await resetDraw(ctx.db, stranger, occasion.id)).toBeNull();
    expect(await code(pickWish(ctx.db, stranger, occasion.id, mine.id))).toBe('NOT_FOUND');
    const theirs = await createOccasion(ctx.db, stranger, general());
    expect(await code(pickWish(ctx.db, stranger, theirs.id, mine.id))).toBe('NOT_FOUND');
    await pickWish(ctx.db, luis, occasion.id, mine.id);
    expect(await unpickWish(ctx.db, { ...luis, tenant_id: stranger.tenant_id }, mine.id)).toBe(false);

    expect(
      await code(createOccasion(ctx.db, owner, { name: 'x', kind: 'birthday', date: null, honoree_id: stranger.id }))
    ).toBe('INVALID_MEMBER');
    expect(
      await code(
        createOccasion(ctx.db, owner, { name: 'x', kind: 'secret_santa', date: null, participant_ids: [owner.id, ana.id, stranger.id] })
      )
    ).toBe('INVALID_MEMBER');
    expect((await getOverview(ctx.db, stranger)).occasions).toHaveLength(1);
  });
});

describe('wish photos', () => {
  const upload = async (actor: SessionUser) =>
    (await createUpload(ctx.db, actor.tenant_id, actor.id, new TextEncoder().encode('RIFF0000WEBPVP8 '))).id;
  const rowsOf = (id: string) => ctx.db.select().from(uploads).where(eq(uploads.id, id));

  it('are used once, protected while in use and released with their wish', async () => {
    const [owner, ana] = await house();
    const [first, second] = [await upload(ana), await upload(ana)];
    const mine = await createWish(ctx.db, ana, wish({ photo_id: first }));
    expect(await discardUpload(ctx.db, ana.tenant_id, ana.id, first)).toBe(false);
    expect(await code(createWish(ctx.db, ana, wish({ photo_id: first })))).toBe('INVALID_PHOTO');
    expect(await code(addShoppingItems(ctx.db, ana.tenant_id, [{ name: 'x', quantity: 1, unit: 'ud', photo_id: first } as never]))).toBe(
      'INVALID_PHOTO'
    );
    await updateWish(ctx.db, ana, mine.id, { photo_id: first });
    await updateWish(ctx.db, ana, mine.id, { photo_id: second });
    expect(await rowsOf(first)).toEqual([]);
    await deleteWish(ctx.db, ana, mine.id);
    expect(await rowsOf(second)).toEqual([]);

    const third = await upload(ana);
    await createWish(ctx.db, ana, wish({ photo_id: third }));
    await removeMember(ctx.db, owner, ana.id);
    expect(await rowsOf(third)).toEqual([]);
  });
});
