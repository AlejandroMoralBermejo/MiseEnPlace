import { asc, eq } from 'drizzle-orm';
import type { Db } from '../db/client';
import { users } from '../db/schema';

/** Never exposes emails or password hashes. */
export async function listMembers(db: Db, tenantId: string) {
  const rows = await db
    .select({ id: users.id, fullName: users.fullName, createdAt: users.createdAt })
    .from(users)
    .where(eq(users.tenantId, tenantId))
    .orderBy(asc(users.fullName), asc(users.id));
  return rows.map((row) => ({ id: row.id, full_name: row.fullName, created_at: row.createdAt.toISOString() }));
}
