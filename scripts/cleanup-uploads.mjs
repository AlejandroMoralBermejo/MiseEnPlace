// Removes photos nothing points at: uploads never attached to anything, and files whose row is
// gone (a deleted tenant, a failed deletion). Only touches things older than 24 hours.
// Usage: node scripts/cleanup-uploads.mjs [--dry-run]   (needs DATABASE_URL and UPLOAD_DIR)
import { readdir, stat, unlink } from 'node:fs/promises';
import { join } from 'node:path';
import pg from 'pg';

const DAY_MS = 24 * 60 * 60 * 1000;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;

const dryRun = process.argv.includes('--dry-run');
const dir = process.env.UPLOAD_DIR || join(process.cwd(), 'data', 'uploads');

if (!process.env.DATABASE_URL) {
  console.error('DATABASE_URL is not set');
  process.exit(1);
}

// Every table that references uploads must be listed here, or its photos would be deleted.
const UNUSED = `
  from uploads u
  where u.created_at < now() - interval '24 hours'
    and not exists (select 1 from shopping_list s where s.photo_id = u.id)
    and not exists (select 1 from wishes w where w.photo_id = u.id)`;

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  const { rows: unused } = await client.query(`${dryRun ? 'select u.id' : 'delete'} ${UNUSED}${dryRun ? '' : ' returning u.id'}`);
  const { rows } = await client.query('select id from uploads');
  const known = new Set(rows.map((row) => row.id));
  if (dryRun) for (const row of unused) known.delete(row.id);

  let removed = 0;
  const names = await readdir(dir).catch((error) => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  for (const name of names) {
    // Anything that is not one of ours stays.
    if (!UUID.test(name) || known.has(name)) continue;
    const path = join(dir, name);
    const wasUnused = unused.some((row) => row.id === name);
    if (!wasUnused && Date.now() - (await stat(path)).mtimeMs < DAY_MS) continue;
    if (!dryRun) await unlink(path);
    removed++;
  }
  console.log(`${dryRun ? 'Would remove' : 'Removed'} ${unused.length} unused rows and ${removed} files`);
} finally {
  await client.end();
}
