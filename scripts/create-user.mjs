// Usage: node scripts/create-user.mjs --tenant "Casa" --email a@b.c --name "Nombre" [--role owner]
// The password comes from USER_PASSWORD or is prompted without echo.
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { parseArgs } from 'node:util';
import { hash } from '@node-rs/argon2';
import pg from 'pg';

// Keep in sync with src/server/auth/password.ts.
const ARGON2_OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

function fail(message) {
  console.error(message);
  process.exit(1);
}

function promptPassword() {
  process.stdout.write('Contraseña: ');
  // Swallows what readline would echo back.
  const muted = new Writable({ write: (_chunk, _encoding, done) => done() });
  const rl = createInterface({ input: process.stdin, output: muted, terminal: Boolean(process.stdin.isTTY) });
  return new Promise((resolve) => {
    let answered = false;
    rl.once('line', (line) => {
      answered = true;
      rl.close();
      process.stdout.write('\n');
      resolve(line);
    });
    rl.once('close', () => {
      if (!answered) resolve('');
    });
  });
}

const { values } = parseArgs({
  options: {
    tenant: { type: 'string' },
    email: { type: 'string' },
    name: { type: 'string' },
    role: { type: 'string', default: 'member' },
  },
});

const tenantName = values.tenant?.trim();
const email = values.email?.trim().toLowerCase();
const fullName = values.name?.trim();

if (!tenantName || !email || !fullName) {
  fail('Uso: node scripts/create-user.mjs --tenant "Casa" --email a@b.c --name "Nombre" [--role owner]');
}
if (!['owner', 'member'].includes(values.role)) fail('--role debe ser owner o member');
if (!process.env.DATABASE_URL) fail('Falta DATABASE_URL');

const password = process.env.USER_PASSWORD || (await promptPassword());
if (password.length < 12 || password.length > 200) fail('La contraseña debe tener entre 12 y 200 caracteres');

const client = new pg.Client({ connectionString: process.env.DATABASE_URL });
await client.connect();
try {
  await client.query('BEGIN');
  const { rows } = await client.query('SELECT id FROM tenants WHERE name = $1', [tenantName]);
  if (rows.length > 1) throw new Error('Hay varios tenants con ese nombre');
  const tenantId =
    rows[0]?.id ?? (await client.query('INSERT INTO tenants (name) VALUES ($1) RETURNING id', [tenantName])).rows[0].id;
  await client.query(
    'INSERT INTO users (tenant_id, email, password_hash, full_name, role) VALUES ($1, $2, $3, $4, $5)',
    [tenantId, email, await hash(password, ARGON2_OPTIONS), fullName, values.role]
  );
  await client.query('COMMIT');
  console.log('Usuario creado');
} catch (error) {
  await client.query('ROLLBACK');
  console.error(error.code === '23505' ? 'Ese correo ya está registrado' : error.message);
  process.exitCode = 1;
} finally {
  await client.end();
}
