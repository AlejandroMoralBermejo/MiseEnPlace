import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';
import { drizzle } from 'drizzle-orm/pglite';
import { migrate } from 'drizzle-orm/pglite/migrator';
import * as schema from '../db/schema';

/** In-memory Postgres built from the real migrations. */
export async function createTestDb() {
  const client = new PGlite();
  const db = drizzle(client, { schema });
  await migrate(db, { migrationsFolder: fileURLToPath(new URL('../../../drizzle', import.meta.url)) });
  return { db, client };
}

/** A fresh tenant with one user, so tests do not depend on each other's rows. */
export async function createTenantWithUser(db: Awaited<ReturnType<typeof createTestDb>>['db'], name = 'Casa') {
  const [tenant] = await db.insert(schema.tenants).values({ name }).returning();
  const [user] = await db
    .insert(schema.users)
    .values({
      tenantId: tenant.id,
      email: `${tenant.id}@example.test`,
      passwordHash: '!',
      fullName: name,
    })
    .returning();
  return { tenantId: tenant.id, userId: user.id };
}
