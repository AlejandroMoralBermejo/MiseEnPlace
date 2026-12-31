import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as login } from '@/app/api/auth/login/route';
import { POST as logout } from '@/app/api/auth/logout/route';
import { GET as me } from '@/app/api/auth/me/route';
import { POST as register } from '@/app/api/auth/register/route';
import { DELETE as deleteMeal } from '@/app/api/meals/[id]/route';
import { POST as createMeal } from '@/app/api/meals/route';
import { setDbForTests } from '../db/client';
import { users } from '../db/schema';
import { createTestDb } from '../testing/db';

// The cookie store is Next's; this stands in for the browser's jar.
const jar = vi.hoisted(() => new Map<string, string>());
vi.mock('next/headers', () => ({
  cookies: async () => ({
    get: (name: string) => (jar.has(name) ? { name, value: jar.get(name) } : undefined),
    set: (name: string, value: string) => (value ? jar.set(name, value) : jar.delete(name)),
  }),
}));

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let ipCounter = 0;
let ip: string;

beforeAll(async () => {
  ctx = await createTestDb();
  setDbForTests(ctx.db);
});
afterAll(async () => {
  await ctx.client.close();
});
beforeEach(() => {
  jar.clear();
  // A new address per test keeps the in-memory limiters independent.
  ip = `198.51.100.${++ipCounter}`;
  vi.unstubAllEnvs();
});

const noParams = { params: Promise.resolve({}) };

function post(body?: unknown, headers: Record<string, string> = {}, method = 'POST') {
  return new Request('http://app.test/api', {
    method,
    headers: { host: 'app.test', 'x-forwarded-for': ip, ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

const account = (email: string) => ({
  tenant_name: 'Casa',
  full_name: 'Persona',
  email,
  password: 'synthetic-password-1',
});

async function signUp(email: string) {
  vi.stubEnv('REGISTRATION_ENABLED', 'true');
  const response = await register(post(account(email)), noParams);
  expect(response.status).toBe(201);
  return (await response.json()).user;
}

describe('register', () => {
  it.each([undefined, 'false', 'TRUE'])('does not exist when REGISTRATION_ENABLED is %s', async (value) => {
    vi.stubEnv('REGISTRATION_ENABLED', value);
    // An unreadable body proves the flag is checked first.
    const request = new Request('http://app.test/api', { method: 'POST', body: 'not json' });

    const response = await register(request, noParams);

    expect(response.status).toBe(404);
    expect(request.bodyUsed).toBe(false);
  });

  it('creates an owner with a session, and refuses the same email again', async () => {
    const user = await signUp('  Owner@Example.test ');
    expect(user).toMatchObject({ email: 'owner@example.test', role: 'owner' });
    expect(await (await me(post(undefined, {}, 'GET'), noParams)).json()).toEqual({ user });

    const again = await register(post(account('owner@example.test')), noParams);

    expect(again.status).toBe(409);
  });
});

describe('login and logout', () => {
  it('answers an unknown email exactly like a wrong password', async () => {
    await signUp('known@example.test');
    jar.clear();

    const unknown = await login(post({ email: 'nobody@example.test', password: 'x' }), noParams);
    const wrong = await login(post({ email: 'known@example.test', password: 'x' }), noParams);

    expect([unknown.status, wrong.status]).toEqual([401, 401]);
    expect(await unknown.json()).toEqual(await wrong.json());
    expect(jar.size).toBe(0);
  });

  it('upgrades a bcrypt hash on login and ends the session on logout', async () => {
    const user = await signUp('legacy@example.test');
    const { hashSync } = await import('bcryptjs');
    await ctx.db
      .update(users)
      .set({ passwordHash: hashSync('imported-password', 4) })
      .where(eq(users.id, user.id));
    jar.clear();

    const response = await login(post({ email: 'Legacy@example.test', password: 'imported-password' }), noParams);

    expect(response.status).toBe(200);
    const [row] = await ctx.db.select().from(users).where(eq(users.id, user.id));
    expect(row.passwordHash).toMatch(/^\$argon2id\$/);

    const token = jar.get('mep_session')!;
    expect((await logout(post(), noParams)).status).toBe(204);
    jar.set('mep_session', token);
    expect((await me(post(undefined, {}, 'GET'), noParams)).status).toBe(401);
  });

  it('answers 429 once the attempts are used up', async () => {
    const attempt = () => login(post({ email: 'limited@example.test', password: 'x' }), noParams);
    for (let i = 0; i < 5; i++) expect((await attempt()).status).toBe(401);

    expect((await attempt()).status).toBe(429);
  });
});

describe('protected routes', () => {
  const meal = {
    name: 'Sopa',
    ingredients: [],
    preparation: null,
    date: '2026-03-10',
    meal_type_id: 3,
    responsible_id: null,
  };

  it('need a session', async () => {
    expect((await createMeal(post(meal), noParams)).status).toBe(401);
  });

  it('refuse a cross-site write', async () => {
    await signUp('csrf@example.test');

    const response = await createMeal(post(meal, { origin: 'https://evil.test' }), noParams);

    expect(response.status).toBe(403);
    expect((await createMeal(post(meal, { origin: 'http://app.test' }), noParams)).status).toBe(201);
  });

  it.each([
    ['an impossible date', { ...meal, date: '2026-02-30' }],
    ['a missing name', { ...meal, name: '  ' }],
  ])('reject %s', async (_label, body) => {
    await signUp(`invalid-${ipCounter}@example.test`);

    expect((await createMeal(post(body), noParams)).status).toBe(400);
  });

  it('answer 404 for another tenant and for a malformed id', async () => {
    await signUp('first@example.test');
    const created = await (await createMeal(post(meal), noParams)).json();
    await signUp('second@example.test');

    const remove = (id: string) => deleteMeal(post(undefined, {}, 'DELETE'), { params: Promise.resolve({ id }) });

    expect((await remove(created.id)).status).toBe(404);
    expect((await remove('not-a-uuid')).status).toBe(404);
  });
});
