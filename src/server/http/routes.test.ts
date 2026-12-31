import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { POST as login } from '@/app/api/auth/login/route';
import { POST as logout } from '@/app/api/auth/logout/route';
import { GET as me } from '@/app/api/auth/me/route';
import { POST as register } from '@/app/api/auth/register/route';
import { DELETE as deleteMeal } from '@/app/api/meals/[id]/route';
import { POST as createMeal } from '@/app/api/meals/route';
import { GET as pushConfigRoute } from '@/app/api/push/route';
import { POST as pushStatus } from '@/app/api/push/status/route';
import { PUT as pushSubscribe } from '@/app/api/push/subscription/route';
import { GET as getPhoto } from '@/app/api/uploads/[id]/route';
import { POST as uploadPhoto } from '@/app/api/uploads/route';
import { MAX_UPLOAD_BYTES } from '@/lib/uploads';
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

describe('uploads', () => {
  const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);
  let dir: string;
  beforeAll(async () => {
    dir = await mkdtemp(join(tmpdir(), 'uploads-'));
  });
  afterAll(async () => {
    await rm(dir, { recursive: true, force: true });
  });
  beforeEach(() => {
    vi.stubEnv('UPLOAD_DIR', dir);
  });

  const upload = (body: BodyInit, headers: Record<string, string> = {}) =>
    uploadPhoto(
      new Request('http://app.test/api/uploads', {
        method: 'POST',
        headers: { host: 'app.test', ...headers },
        body,
        // Needed by Node for a streamed body.
        ...{ duplex: 'half' },
      }),
      noParams
    );
  const fetchPhoto = (id: string) => getPhoto(post(undefined, {}, 'GET'), { params: Promise.resolve({ id }) });

  it('needs a session and the same origin', async () => {
    expect((await upload(jpeg)).status).toBe(401);
    await signUp('origin@example.test');
    expect((await upload(jpeg, { origin: 'https://evil.test' })).status).toBe(403);
  });

  it('serves a photo only to its own house, with the sniffed type', async () => {
    await signUp('photos@example.test');
    const created = await upload(jpeg, { 'content-type': 'text/html' });
    expect(created.status).toBe(201);
    const { id } = await created.json();

    const served = await fetchPhoto(id);
    expect(served.status).toBe(200);
    expect(Object.fromEntries(served.headers)).toMatchObject({
      'content-type': 'image/jpeg',
      'content-disposition': 'inline; filename="foto.jpg"',
      'x-content-type-options': 'nosniff',
      'cache-control': 'private, max-age=31536000, immutable',
    });
    expect(new Uint8Array(await served.arrayBuffer())).toEqual(jpeg);

    await signUp('neighbour@example.test');
    expect((await fetchPhoto(id)).status).toBe(404);
    expect((await fetchPhoto('not-an-id')).status).toBe(404);
  });

  it('refuses other content and anything over the limit, however it is declared', async () => {
    await signUp('limits@example.test');
    const big = new Uint8Array(MAX_UPLOAD_BYTES + 1);
    big.set(jpeg);
    // A stream carries no Content-Length, so only counting while reading can stop it.
    const chunked = new ReadableStream({
      start(controller) {
        controller.enqueue(big.subarray(0, MAX_UPLOAD_BYTES));
        controller.enqueue(big.subarray(MAX_UPLOAD_BYTES));
        controller.close();
      },
    });

    expect((await upload('<svg/>', { 'content-type': 'image/jpeg' })).status).toBe(415);
    expect((await upload(chunked)).status).toBe(413);
    expect((await upload(jpeg, { 'content-length': String(MAX_UPLOAD_BYTES + 1) })).status).toBe(413);
    expect((await upload(big.subarray(0, MAX_UPLOAD_BYTES))).status).toBe(201);
  });
});

describe('push notifications', () => {
  const keys = { p256dh: 'p'.repeat(87), auth: 'a'.repeat(22) };
  const enable = () => {
    // Well-formed placeholders: nothing is sent here.
    vi.stubEnv('VAPID_PUBLIC_KEY', 'A'.repeat(87));
    vi.stubEnv('VAPID_PRIVATE_KEY', 'A'.repeat(43));
    vi.stubEnv('VAPID_SUBJECT', 'https://example.test');
  };

  it('does not exist without VAPID keys', async () => {
    await signUp('push-off@example.test');
    vi.stubEnv('VAPID_PUBLIC_KEY', '');

    expect((await pushConfigRoute(post(undefined, {}, 'GET'), noParams)).status).toBe(404);
    expect((await pushSubscribe(post({ endpoint: 'https://fcm.googleapis.com/x', keys }, {}, 'PUT'), noParams)).status).toBe(404);
  });

  it('hands out the public key and registers only real push services', async () => {
    await signUp('push-on@example.test');
    enable();
    const endpoint = 'https://fcm.googleapis.com/fcm/send/route';

    expect(await (await pushConfigRoute(post(undefined, {}, 'GET'), noParams)).json()).toEqual({ public_key: 'A'.repeat(87) });
    const rejected = await pushSubscribe(post({ endpoint: 'https://169.254.169.254/latest', keys }, {}, 'PUT'), noParams);
    expect(rejected.status).toBe(400);
    expect((await pushSubscribe(post({ endpoint, keys }, {}, 'PUT'), noParams)).status).toBe(200);
    expect(await (await pushStatus(post({ endpoint }), noParams)).json()).toEqual({
      subscription: { notify_assigned: true, notify_daily: true },
    });
  });

  it('needs a session', async () => {
    enable();

    expect((await pushConfigRoute(post(undefined, {}, 'GET'), noParams)).status).toBe(401);
  });
});
