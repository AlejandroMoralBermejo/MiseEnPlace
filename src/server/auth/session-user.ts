import type { users } from '../db/schema';
import type { SessionUser } from './types';

export function toSessionUser(row: typeof users.$inferSelect): SessionUser {
  return { id: row.id, tenant_id: row.tenantId, email: row.email, full_name: row.fullName, role: row.role };
}
