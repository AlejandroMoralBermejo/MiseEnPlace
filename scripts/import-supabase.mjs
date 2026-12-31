// One-off import from the old Supabase project into the new database.
// NOT TESTED against a real Supabase instance: check the printed counts and the app
// afterwards. Run it after the migrations, on an empty target.
//
// Usage: SUPABASE_DB_URL=... DATABASE_URL=... node scripts/import-supabase.mjs --tenant "Casa" [--force]
//
// User ids and bcrypt hashes are kept, so nobody has to change their password.
import { parseArgs } from 'node:util';
import pg from 'pg';

const { values } = parseArgs({
  options: { tenant: { type: 'string' }, force: { type: 'boolean', default: false } },
});

const tenantName = values.tenant?.trim();
if (!tenantName || !process.env.SUPABASE_DB_URL || !process.env.DATABASE_URL) {
  console.error('Faltan --tenant, SUPABASE_DB_URL o DATABASE_URL');
  process.exit(1);
}

const source = new pg.Client({ connectionString: process.env.SUPABASE_DB_URL });
const target = new pg.Client({ connectionString: process.env.DATABASE_URL });

// Dates and timestamps travel as text: parsing them into JS Dates would shift or truncate them.
const read = async (sql) => (await source.query(sql)).rows;

async function insert(table, row) {
  const columns = Object.keys(row);
  await target.query(
    `INSERT INTO ${table} (${columns.join(', ')}) VALUES (${columns.map((_, i) => `$${i + 1}`).join(', ')})`,
    Object.values(row)
  );
}

async function run() {
  const { rows } = await target.query('SELECT count(*)::int AS count FROM users');
  if (rows[0].count > 0 && !values.force) {
    throw new Error('La base de destino ya tiene usuarios (usa --force para continuar)');
  }

  const tenantId = (await target.query('INSERT INTO tenants (name) VALUES ($1) RETURNING id', [tenantName])).rows[0].id;
  const counts = { users: 0, meals: 0, meals_without_date: 0, inventory: 0, stores: 0, shopping_list: 0 };

  const users = await read(`
    SELECT u.id, lower(trim(u.email)) AS email, u.encrypted_password AS password_hash,
           p.full_name, u.created_at::text AS created_at
    FROM auth.users u LEFT JOIN public.profiles p ON p.id = u.id
    WHERE u.email IS NOT NULL AND u.deleted_at IS NULL
    ORDER BY u.created_at`);
  const userIds = new Set();
  for (const user of users) {
    await insert('users', {
      id: user.id,
      tenant_id: tenantId,
      email: user.email,
      // '!' never verifies: accounts without a password cannot log in.
      password_hash: user.password_hash || '!',
      full_name: user.full_name?.trim() || user.email.split('@')[0],
      role: counts.users === 0 ? 'owner' : 'member',
      created_at: user.created_at,
    });
    userIds.add(user.id);
    counts.users++;
  }

  // Meal type ids may differ between databases, so they are matched by name.
  const typeIds = new Map();
  for (const type of await read('SELECT id, name FROM public.meal_types')) {
    await target.query('INSERT INTO meal_types (name) VALUES ($1) ON CONFLICT (name) DO NOTHING', [type.name]);
    const found = await target.query('SELECT id FROM meal_types WHERE name = $1', [type.name]);
    typeIds.set(type.id, found.rows[0].id);
  }

  const meals = await read(`
    SELECT id, name, ingredients, preparation, date::text AS date, meal_type_id, responsible_id,
           created_at::text AS created_at, updated_at::text AS updated_at
    FROM public.meals`);
  const now = new Date().toISOString();
  for (const meal of meals) {
    if (!meal.date) {
      counts.meals_without_date++;
      continue;
    }
    await insert('meals', {
      id: meal.id,
      tenant_id: tenantId,
      name: meal.name ?? 'Sin nombre',
      ingredients: meal.ingredients?.filter((value) => value !== null) ?? [],
      preparation: meal.preparation,
      date: meal.date,
      meal_type_id: typeIds.get(meal.meal_type_id) ?? 2,
      responsible_id: userIds.has(meal.responsible_id) ? meal.responsible_id : null,
      created_at: meal.created_at ?? now,
      updated_at: meal.updated_at ?? meal.created_at ?? now,
    });
    counts.meals++;
  }

  const inventory = await read(
    'SELECT ingredient_name, quantity, unit, updated_at::text AS updated_at FROM public.inventory'
  );
  for (const item of inventory) {
    await insert('inventory', {
      tenant_id: tenantId,
      ingredient_name: item.ingredient_name ?? 'Sin nombre',
      quantity: item.quantity ?? 0,
      unit: item.unit || 'unidades',
      updated_at: item.updated_at ?? now,
    });
    counts.inventory++;
  }

  const shopping = await read(`
    SELECT ingredient_name, quantity, unit, store, notes, purchased, date::text AS date,
           created_at::text AS created_at
    FROM public.shopping_list`);
  // The old free-text store becomes a row per distinct name, as migration 0002 does.
  // Keep the palette in step with src/lib/stores.ts.
  const palette = ['#C2470A', '#7A3FC4', '#17703F', '#0E7490', '#B0257A', '#8A6A00'];
  const storeIds = new Map();
  async function storeId(text) {
    const name = text?.trim();
    if (!name || name.toLowerCase() === 'sin tienda') return null;
    const key = name.toLowerCase();
    if (!storeIds.has(key)) {
      const color = palette[storeIds.size % palette.length];
      const created = await target.query('INSERT INTO stores (tenant_id, name, color) VALUES ($1, $2, $3) RETURNING id', [
        tenantId,
        name,
        color,
      ]);
      storeIds.set(key, created.rows[0].id);
      counts.stores++;
    }
    return storeIds.get(key);
  }

  for (const item of shopping) {
    await insert('shopping_list', {
      tenant_id: tenantId,
      ingredient_name: item.ingredient_name ?? 'Sin nombre',
      quantity: item.quantity ?? 1,
      unit: item.unit || 'unidades',
      store_id: await storeId(item.store),
      notes: item.notes ?? '',
      purchased: item.purchased ?? false,
      date: item.date,
      created_at: item.created_at ?? now,
    });
    counts.shopping_list++;
  }

  return counts;
}

await source.connect();
await target.connect();
try {
  await target.query('BEGIN');
  const counts = await run();
  await target.query('COMMIT');
  console.log('Importación completada:', counts);
} catch (error) {
  await target.query('ROLLBACK');
  // Only the message: error details can contain row data.
  console.error('Importación cancelada:', error.message);
  process.exitCode = 1;
} finally {
  await source.end();
  await target.end();
}
