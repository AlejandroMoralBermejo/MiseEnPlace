import { and, eq } from 'drizzle-orm';
import { toSessionUser } from '../auth/session-user';
import type { Db } from '../db/client';
import { users } from '../db/schema';

export async function updateFullName(db: Db, tenantId: string, userId: string, fullName: string) {
  const [row] = await db
    .update(users)
    .set({ fullName })
    .where(and(eq(users.tenantId, tenantId), eq(users.id, userId)))
    .returning();
  return row ? toSessionUser(row) : null;
}
