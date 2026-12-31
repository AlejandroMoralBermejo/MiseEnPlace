import { eq } from 'drizzle-orm';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { SessionUser } from '../auth/types';
import { notificationRuns, pushSubscriptions, users } from '../db/schema';
import { notifyIfAssigned } from '../push/assigned';
import { runDaily } from '../push/daily';
import { deliver } from '../push/deliver';
import { testMessage } from '../push/messages';
import type { PushPayload, PushSender, SendResult } from '../push/sender';
import { createTenantWithUser, createTestDb } from '../testing/db';
import {
  claimRun,
  deleteSubscription,
  getPreferences,
  listSubscriptions,
  MAX_SUBSCRIPTIONS_PER_USER,
  saveSubscription,
  setPreferences,
} from './push';
import { completeTask, createTask } from './tasks';

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let ana: SessionUser;
let luis: SessionUser;
let other: SessionUser;

const endpoint = (name: string) => `https://fcm.googleapis.com/fcm/send/${name}`;
const browser = (name: string) => ({ endpoint: endpoint(name), keys: { p256dh: 'p'.repeat(87), auth: 'a'.repeat(22) } });

const sessionUser = (row: typeof users.$inferSelect): SessionUser => ({
  id: row.id,
  tenant_id: row.tenantId,
  email: row.email,
  full_name: row.fullName,
  role: row.role,
});

async function person(name: string) {
  const { userId } = await createTenantWithUser(ctx.db, name);
  const [row] = await ctx.db.select().from(users).where(eq(users.id, userId));
  return sessionUser(row);
}

const save = (user: SessionUser, name: string) => saveSubscription(ctx.db, user.tenant_id, user.id, browser(name));

/** A fake push service: records what would have been sent. */
function fakeSender(result: SendResult = 'sent') {
  const sent: { endpoint: string; payload: PushPayload; ttl: number }[] = [];
  const send: PushSender = async (target, payload, ttl) => {
    sent.push({ endpoint: target.endpoint, payload, ttl });
    return result;
  };
  return { sent, send };
}

const task = (assignee: string | null, due: string | null = null, title = 'Barrer') => ({
  title,
  assignee_id: assignee,
  due_date: due,
  repeat: 'none' as const,
});

beforeAll(async () => {
  ctx = await createTestDb();
});
afterAll(async () => {
  await ctx.client.close();
});
beforeEach(async () => {
  await ctx.client.exec('delete from tenants; delete from notification_runs;');
  ana = await person('Ana');
  const [row] = await ctx.db
    .insert(users)
    .values({ tenantId: ana.tenant_id, email: 'luis@example.test', passwordHash: '!', fullName: 'Luis' })
    .returning();
  luis = sessionUser(row);
  other = await person('Otra');
});

describe('subscriptions', () => {
  it('keeps the preferences when the same person registers the browser again', async () => {
    expect(await save(ana, 'one')).toEqual({ notify_assigned: true, notify_daily: true });
    await setPreferences(ctx.db, ana.id, endpoint('one'), { notify_daily: false });

    expect(await save(ana, 'one')).toEqual({ notify_assigned: true, notify_daily: false });
    expect(await listSubscriptions(ctx.db, ana.tenant_id, ana.id)).toHaveLength(1);
  });

  it('hands a browser over to whoever registers it, with the default preferences', async () => {
    await save(ana, 'shared');
    await setPreferences(ctx.db, ana.id, endpoint('shared'), { notify_daily: false });

    expect(await save(other, 'shared')).toEqual({ notify_assigned: true, notify_daily: true });
    expect(await listSubscriptions(ctx.db, ana.tenant_id, ana.id)).toEqual([]);
    expect(await listSubscriptions(ctx.db, other.tenant_id, other.id)).toHaveLength(1);
  });

  it('gives nobody else access, in the house or outside it', async () => {
    await save(ana, 'one');

    for (const stranger of [luis, other]) {
      expect(await getPreferences(ctx.db, stranger.id, endpoint('one'))).toBeNull();
      expect(await setPreferences(ctx.db, stranger.id, endpoint('one'), { notify_daily: false })).toBeNull();
      await deleteSubscription(ctx.db, stranger.id, endpoint('one'));
    }
    expect(await listSubscriptions(ctx.db, other.tenant_id, ana.id)).toEqual([]);
    expect(await getPreferences(ctx.db, ana.id, endpoint('one'))).toEqual({ notify_assigned: true, notify_daily: true });

    await deleteSubscription(ctx.db, ana.id, endpoint('one'));
    expect(await getPreferences(ctx.db, ana.id, endpoint('one'))).toBeNull();
  });

  it('drops the oldest past the limit', async () => {
    for (let i = 0; i <= MAX_SUBSCRIPTIONS_PER_USER; i++) await save(ana, `b${i}`);

    const endpoints = (await listSubscriptions(ctx.db, ana.tenant_id, ana.id)).map((row) => row.endpoint);
    expect(endpoints).toHaveLength(MAX_SUBSCRIPTIONS_PER_USER);
    expect(endpoints).not.toContain(endpoint('b0'));
  });

  it('goes with its user', async () => {
    await save(luis, 'one');
    await ctx.db.delete(users).where(eq(users.id, luis.id));

    expect(await ctx.db.select().from(pushSubscriptions)).toEqual([]);
  });
});

describe('delivering', () => {
  it('forgets a subscription the push service no longer knows', async () => {
    await save(ana, 'one');
    const rows = await listSubscriptions(ctx.db, ana.tenant_id, ana.id);

    expect(await deliver(ctx.db, rows, testMessage, 60, fakeSender('failed').send)).toBe(0);
    expect(await listSubscriptions(ctx.db, ana.tenant_id, ana.id)).toHaveLength(1);
    expect(await deliver(ctx.db, rows, testMessage, 60, fakeSender('gone').send)).toBe(0);
    expect(await listSubscriptions(ctx.db, ana.tenant_id, ana.id)).toEqual([]);
  });

  it('never calls an endpoint that is not a push service', async () => {
    await save(ana, 'one');
    await ctx.db.update(pushSubscriptions).set({ endpoint: 'https://127.0.0.1/admin' });
    const { sent, send } = fakeSender();

    await deliver(ctx.db, await listSubscriptions(ctx.db, ana.tenant_id, ana.id), testMessage, 60, send);

    expect(sent).toEqual([]);
  });
});

describe('assigning a task', () => {
  it('tells only the new assignee, on the browsers that want it', async () => {
    await save(ana, 'ana');
    await save(luis, 'luis');
    await save(luis, 'luis-muted');
    await setPreferences(ctx.db, luis.id, endpoint('luis-muted'), { notify_assigned: false });
    const { sent, send } = fakeSender();
    const created = await createTask(ctx.db, ana.tenant_id, ana.id, task(luis.id));

    await notifyIfAssigned(ctx.db, ana, null, created, send);

    expect(sent.map((s) => s.endpoint)).toEqual([endpoint('luis')]);
    expect(sent[0]).toMatchObject({ ttl: 43_200, payload: { body: 'Ana: Barrer' } });
  });

  it('never rejects', async () => {
    await save(luis, 'luis');
    const created = await createTask(ctx.db, ana.tenant_id, ana.id, task(luis.id));

    await expect(
      notifyIfAssigned(ctx.db, ana, null, created, async () => {
        throw new Error('offline');
      }),
    ).resolves.toBeUndefined();
  });
});

describe('the daily summary', () => {
  const nine = new Date('2026-01-10T08:00:00Z');

  it('sends each person their own pending tasks due today or overdue, once a day', async () => {
    await save(ana, 'ana');
    await save(luis, 'luis');
    await save(other, 'other');
    await createTask(ctx.db, ana.tenant_id, ana.id, task(luis.id, '2026-01-09', 'Atrasada'));
    await createTask(ctx.db, ana.tenant_id, ana.id, task(luis.id, '2026-01-10', 'De hoy'));
    await createTask(ctx.db, ana.tenant_id, ana.id, task(luis.id, '2026-01-11', 'De mañana'));
    await createTask(ctx.db, ana.tenant_id, ana.id, task(luis.id, null, 'Sin fecha'));
    await createTask(ctx.db, ana.tenant_id, ana.id, task(null, '2026-01-10', 'De nadie'));
    const done = await createTask(ctx.db, ana.tenant_id, ana.id, task(ana.id, '2026-01-10', 'Hecha'));
    await completeTask(ctx.db, ana.tenant_id, ana.id, done.id, '2026-01-10');
    const { sent, send } = fakeSender();

    await runDaily(ctx.db, nine, send);
    await runDaily(ctx.db, new Date('2026-01-10T09:00:00Z'), send);

    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({
      endpoint: endpoint('luis'),
      ttl: 21_600,
      payload: { title: 'Tus tareas de hoy', body: 'Atrasada, De hoy. 1 atrasada' },
    });
  });

  it('leaves out who turned it off', async () => {
    await save(luis, 'luis');
    await setPreferences(ctx.db, luis.id, endpoint('luis'), { notify_daily: false });
    await createTask(ctx.db, ana.tenant_id, ana.id, task(luis.id, '2026-01-10'));
    const { sent, send } = fakeSender();

    await runDaily(ctx.db, nine, send);

    expect(sent).toEqual([]);
  });

  it('does nothing before nine', async () => {
    const { send } = fakeSender();

    await runDaily(ctx.db, new Date('2026-01-10T07:00:00Z'), send);

    expect(await ctx.db.select().from(notificationRuns)).toEqual([]);
  });

  it('is claimed only once', async () => {
    expect(await claimRun(ctx.db, 'daily', '2026-01-10')).toBe(true);
    expect(await claimRun(ctx.db, 'daily', '2026-01-10')).toBe(false);
    expect(await claimRun(ctx.db, 'daily', '2026-01-11')).toBe(true);
  });
});
