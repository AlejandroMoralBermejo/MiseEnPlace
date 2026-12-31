import type { PgDatabase, PgQueryResultHKT } from 'drizzle-orm/pg-core';
import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool } from 'pg';
import * as schema from './schema';

/** Fits both the node-postgres driver (production) and pglite (tests). */
export type Db = PgDatabase<PgQueryResultHKT, typeof schema>;

// Kept on globalThis so dev hot reloads do not leak connection pools.
const holder = globalThis as typeof globalThis & { mepDb?: Db };

/** Lazy: nothing connects (or needs DATABASE_URL) at import or build time. */
export function getDb(): Db {
  if (!holder.mepDb) {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) throw new Error('DATABASE_URL is not set');
    const pool = new Pool({ connectionString });
    // An idle client losing its connection must not crash the process.
    pool.on('error', (error) => console.error('Postgres pool error:', error.message));
    holder.mepDb = drizzle(pool, { schema });
  }
  return holder.mepDb;
}

export function setDbForTests(db: Db): void {
  holder.mepDb = db;
}
