import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { createTenantWithUser, createTestDb } from '../testing/db';
import {
  SESSION_RENEW_AFTER_SECONDS,
  SESSION_TTL_SECONDS,
  extendSession,
  findSession,
  insertSession,
  isRenewalDue,
} from './session-store';

const DAY = 24 * 60 * 60 * 1000;
const start = new Date('2027-01-01T00:00:00Z');
const after = (ms: number) => new Date(start.getTime() + ms);
const TTL = SESSION_TTL_SECONDS * 1000;

let ctx: Awaited<ReturnType<typeof createTestDb>>;
let userId: string;

beforeAll(async () => {
  ctx = await createTestDb();
  ({ userId } = await createTenantWithUser(ctx.db, 'Casa'));
});
afterAll(async () => {
  await ctx.client.close();
});

describe('isRenewalDue', () => {
  const expiresAt = after(TTL);

  it('leaves a session alone during the first renewal period', () => {
    expect(isRenewalDue(expiresAt, start)).toBe(false);
    expect(isRenewalDue(expiresAt, after(SESSION_RENEW_AFTER_SECONDS * 1000 - 1000))).toBe(false);
  });

  it('asks for a renewal once a full period has passed', () => {
    expect(isRenewalDue(expiresAt, after(SESSION_RENEW_AFTER_SECONDS * 1000))).toBe(true);
    expect(isRenewalDue(expiresAt, after(200 * DAY))).toBe(true);
  });
});

describe('session lifetime', () => {
  it('ends after a full period without use', async () => {
    const token = await insertSession(ctx.db, userId, start);
    expect(await findSession(ctx.db, token, after(TTL - 1000))).not.toBeNull();
    expect(await findSession(ctx.db, token, after(TTL))).toBeNull();
  });

  it('never ends while it keeps being used', async () => {
    const token = await insertSession(ctx.db, userId, start);
    let now = start;
    // Opened every 300 days for well over the original lifetime.
    for (let visit = 1; visit <= 5; visit++) {
      now = after(visit * 300 * DAY);
      const session = await findSession(ctx.db, token, now);
      expect(session).not.toBeNull();
      expect(isRenewalDue(session!.expiresAt, now)).toBe(true);
      expect(await extendSession(ctx.db, session!.sessionId, now)).toBe(true);
    }
    const session = await findSession(ctx.db, token, now);
    expect(session!.expiresAt.getTime()).toBe(now.getTime() + TTL);
  });

  it('does not bring an expired session back', async () => {
    const token = await insertSession(ctx.db, userId, start);
    const session = await findSession(ctx.db, token, start);
    const late = after(TTL + DAY);
    expect(await extendSession(ctx.db, session!.sessionId, late)).toBe(false);
    expect(await findSession(ctx.db, token, late)).toBeNull();
  });
});
