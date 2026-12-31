import { readFileSync } from 'node:fs';
import { PGlite } from '@electric-sql/pglite';
import { describe, expect, it } from 'vitest';

const statements = (tag: string) =>
  readFileSync(new URL(`../../../drizzle/${tag}.sql`, import.meta.url), 'utf8').split('--> statement-breakpoint');

async function apply(client: PGlite, ...tags: string[]) {
  for (const tag of tags) for (const statement of statements(tag)) await client.exec(statement);
}

describe('stores migration', () => {
  it('turns free-text stores into rows per tenant and links every item', async () => {
    const client = new PGlite();
    await apply(client, '0000_init', '0001_seed_meal_types');
    const tenant = async () =>
      (await client.query<{ id: string }>("insert into tenants (name) values ('Casa') returning id")).rows[0].id;
    const a = await tenant();
    const b = await tenant();
    const rows: [string, string, string][] = [
      [a, 'Pan', 'Frutería'],
      [a, 'Uvas', '  frutería '],
      [a, 'Arroz', 'Súper'],
      [a, 'Sal', ''],
      [a, 'Ajo', 'Sin tienda'],
      [b, 'Leche', 'Frutería'],
    ];
    for (const row of rows) {
      await client.query(
        "insert into shopping_list (tenant_id, ingredient_name, unit, store) values ($1, $2, 'kg', $3)",
        row
      );
    }

    // In one transaction, as the Drizzle migrator runs every pending migration.
    await client.exec('begin');
    await apply(client, '0002_stores', '0003_drop_store_text');
    await client.exec('commit');

    const { rows: items } = await client.query<{ item: string; store: string | null; color: string | null }>(
      `select i.ingredient_name as item, s.name as store, s.color
       from shopping_list i left join stores s on s.id = i.store_id and s.tenant_id = i.tenant_id
       order by i.id`
    );
    expect(items.map((row) => [row.item, row.store, row.color])).toEqual([
      ['Pan', 'Frutería', '#C2470A'],
      ['Uvas', 'Frutería', '#C2470A'],
      ['Arroz', 'Súper', '#7A3FC4'],
      ['Sal', null, null],
      ['Ajo', null, null],
      ['Leche', 'Frutería', '#C2470A'],
    ]);
    expect((await client.query('select 1 from stores')).rows).toHaveLength(3);
    await client.close();
    // Booting a Postgres and running the migrations outlasts the default timeout under load.
  }, 30_000);
});
