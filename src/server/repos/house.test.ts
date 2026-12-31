import { eq, sql } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { authenticate } from '../auth/service';
import { findSession, insertSession } from '../auth/session-store';
import type { SessionUser } from '../auth/types';
import { meals, users } from '../db/schema';
import { houseMemberPasswordSchema, houseMemberSchema } from '../http/schemas';
import { createTenantWithUser, createTestDb } from '../testing/db';
import { addMember, getHouse, removeMember, renameHouse, setMemberPassword } from './house';
import { createMeal } from './meals';

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let owner: SessionUser;
let outsider: SessionUser;
let count = 0;

async function createOwner(name: string): Promise<SessionUser> {
  const { tenantId, userId } = await createTenantWithUser(ctx.db, name);
  await ctx.db.update(users).set({ role: 'owner' }).where(eq(users.id, userId));
  return { id: userId, tenant_id: tenantId, email: `${tenantId}@example.test`, full_name: name, role: 'owner' };
}

const PASSWORD = 'temporary-password-1';
const person = () => ({ full_name: 'Persona', email: `person${++count}@example.com`, password: PASSWORD });

async function addPerson(by: SessionUser) {
  const input = person();
  const member = await addMember(ctx.db, by, input);
  const session: SessionUser = { ...member, tenant_id: by.tenant_id };
  return { ...member, session, password: input.password };
}

const ownerOnly = { status: 403, code: 'OWNER_ONLY' };
const missing = { status: 404 };

beforeAll(async () => {
  ctx = await createTestDb();
});
afterAll(async () => {
  await ctx.client.close();
});
beforeEach(async () => {
  owner = await createOwner('Casa A');
  outsider = await createOwner('Casa B');
});

describe('adding a person', () => {
  it('creates a member of the same house who can sign in, and lists only that house', async () => {
    const added = await addMember(ctx.db, owner, { full_name: 'Persona', email: ' New@Example.com ', password: PASSWORD });

    expect(added).toMatchObject({ email: 'new@example.com', role: 'member' });
    expect(await authenticate(ctx.db, 'new@example.com', PASSWORD)).toMatchObject({ tenant_id: owner.tenant_id });
    const house = await getHouse(ctx.db, owner.tenant_id);
    expect(house.name).toBe('Casa A');
    expect(house.members.map((m) => m.id).sort()).toEqual([owner.id, added.id].sort());
    expect(Object.keys(house.members[0]).sort()).toEqual(['email', 'full_name', 'id', 'role']);
  });

  it('gives the same vague answer for an email taken in this house or in another', async () => {
    const taken = person();
    await addMember(ctx.db, outsider, taken);
    const unavailable = { status: 409, message: 'Ese correo no se puede usar' };

    await expect(addMember(ctx.db, owner, { ...taken, email: taken.email.toUpperCase() })).rejects.toMatchObject(unavailable);
    await expect(addMember(ctx.db, owner, { ...taken, email: owner.email })).rejects.toMatchObject(unavailable);
  });

  it('rejects a short password', () => {
    expect(houseMemberSchema.safeParse({ ...person(), password: 'x'.repeat(11) }).success).toBe(false);
    expect(houseMemberPasswordSchema.safeParse({ password: 'x'.repeat(11) }).success).toBe(false);
    expect(houseMemberSchema.safeParse(person()).success).toBe(true);
  });
});

describe('owner-only actions', () => {
  it('are refused to a member', async () => {
    const member = await addPerson(owner);
    const other = await addPerson(owner);

    await expect(renameHouse(ctx.db, member.session, 'Mía')).rejects.toMatchObject(ownerOnly);
    await expect(addMember(ctx.db, member.session, person())).rejects.toMatchObject(ownerOnly);
    await expect(setMemberPassword(ctx.db, member.session, other.id, PASSWORD)).rejects.toMatchObject(ownerOnly);
    await expect(removeMember(ctx.db, member.session, other.id)).rejects.toMatchObject(ownerOnly);
    expect((await getHouse(ctx.db, owner.tenant_id)).members).toHaveLength(3);
  });

  it('are refused when the session says owner but the database does not', async () => {
    const member = await addPerson(owner);
    const stale: SessionUser = { ...member.session, role: 'owner' };

    await expect(renameHouse(ctx.db, stale, 'Mía')).rejects.toMatchObject(ownerOnly);
    await expect(addMember(ctx.db, stale, person())).rejects.toMatchObject(ownerOnly);
    await expect(removeMember(ctx.db, stale, owner.id)).rejects.toMatchObject(ownerOnly);
  });

  it('rename only their own house', async () => {
    await renameHouse(ctx.db, owner, 'Casa nueva');

    expect((await getHouse(ctx.db, owner.tenant_id)).name).toBe('Casa nueva');
    expect((await getHouse(ctx.db, outsider.tenant_id)).name).toBe('Casa B');
  });

  it('cannot reach a person of another house', async () => {
    const member = await addPerson(owner);
    const token = await insertSession(ctx.db, member.id);

    await expect(setMemberPassword(ctx.db, outsider, member.id, 'another-password-2')).rejects.toMatchObject(missing);
    await expect(removeMember(ctx.db, outsider, member.id)).rejects.toMatchObject(missing);

    expect(await findSession(ctx.db, token)).not.toBeNull();
    expect(await authenticate(ctx.db, member.email, PASSWORD)).not.toBeNull();
  });
});

describe('a new temporary password', () => {
  it('replaces the old one and ends every session of that member only', async () => {
    const member = await addPerson(owner);
    const tokens = [await insertSession(ctx.db, member.id), await insertSession(ctx.db, member.id)];
    const ownerToken = await insertSession(ctx.db, owner.id);

    await setMemberPassword(ctx.db, owner, member.id, 'another-password-2');

    for (const token of tokens) expect(await findSession(ctx.db, token)).toBeNull();
    expect(await findSession(ctx.db, ownerToken)).not.toBeNull();
    expect(await authenticate(ctx.db, member.email, PASSWORD)).toBeNull();
    expect(await authenticate(ctx.db, member.email, 'another-password-2')).not.toBeNull();
  });

  it('is not the way to change your own', async () => {
    await expect(setMemberPassword(ctx.db, owner, owner.id, PASSWORD)).rejects.toMatchObject({ code: 'SELF' });
  });
});

describe('removing a person', () => {
  it('ends their sessions and keeps their meals without a responsible', async () => {
    const member = await addPerson(owner);
    const token = await insertSession(ctx.db, member.id);
    const meal = await createMeal(ctx.db, owner.tenant_id, {
      name: 'Lentejas',
      ingredients: [],
      preparation: null,
      date: '2026-01-02',
      meal_type_id: 1,
      responsible_id: member.id,
    });

    await removeMember(ctx.db, owner, member.id);

    expect(await findSession(ctx.db, token)).toBeNull();
    const [row] = await ctx.db.select().from(meals).where(eq(meals.id, meal.id));
    expect(row).toMatchObject({ name: 'Lentejas', responsibleId: null });
    expect((await getHouse(ctx.db, owner.tenant_id)).members.map((m) => m.id)).toEqual([owner.id]);
  });

  // Guards future tables: a reference to users must never block the removal nor delete household data.
  it('is safe for every foreign key that points to users', async () => {
    const { rows } = await ctx.db.execute(sql`
      select conrelid::regclass::text as table, confdeltype as on_delete
      from pg_constraint where contype = 'f' and confrelid = 'users'::regclass
    `);

    const personal: Record<string, string[]> = {
      sessions: ['c'],
      wishes: ['c'],
      gift_picks: ['c'],
      push_subscriptions: ['c'],
      // Participating cascades; being someone's recipient sets null.
      gift_participants: ['c', 'n'],
      // A birthday goes with its honoree; its creator is only forgotten.
      gift_occasions: ['c', 'n'],
    };

    for (const { table, on_delete } of rows as { table: string; on_delete: string }[]) {
      // 'c' cascades, 'n' sets null. Only what is personal may go with its user.
      const allowed = personal[table] ?? ['n'];
      expect([table, allowed.includes(on_delete)]).toEqual([table, true]);
    }
  });

  it('never leaves a house without an owner', async () => {
    await expect(removeMember(ctx.db, owner, owner.id)).rejects.toMatchObject({ code: 'SELF' });

    const second = await addPerson(owner);
    await ctx.db.update(users).set({ role: 'owner' }).where(eq(users.id, second.id));
    const secondOwner: SessionUser = { ...second.session, role: 'owner' };
    const results = await Promise.allSettled([
      removeMember(ctx.db, owner, second.id),
      removeMember(ctx.db, secondOwner, owner.id),
    ]);

    expect(results.map((r) => r.status).sort()).toEqual(['fulfilled', 'rejected']);
    expect((await getHouse(ctx.db, owner.tenant_id)).members.filter((m) => m.role === 'owner')).toHaveLength(1);
  });
});
