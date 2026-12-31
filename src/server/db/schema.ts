import { sql } from 'drizzle-orm';
import { STORE_COLORS } from '../../lib/stores';
import {
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  pgTable,
  serial,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';

const timestamptz = (name: string) => timestamp(name, { withTimezone: true }).notNull().defaultNow();

export const tenants = pgTable('tenants', {
  id: uuid('id').primaryKey().defaultRandom(),
  name: text('name').notNull(),
  createdAt: timestamptz('created_at'),
});

const tenantId = () =>
  uuid('tenant_id')
    .notNull()
    .references(() => tenants.id, { onDelete: 'cascade' });

export const users = pgTable(
  'users',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    /** Always stored lowercased and trimmed. */
    email: text('email').notNull().unique(),
    passwordHash: text('password_hash').notNull(),
    fullName: text('full_name').notNull(),
    role: text('role', { enum: ['owner', 'member'] }).notNull().default('member'),
    createdAt: timestamptz('created_at'),
  },
  (t) => [
    index('users_tenant_id_idx').on(t.tenantId),
    check('users_role_check', sql`${t.role} in ('owner', 'member')`),
  ]
);

export const sessions = pgTable(
  'sessions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    /** SHA-256 (hex) of the cookie token; the token itself is never stored. */
    tokenHash: text('token_hash').notNull().unique(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    expiresAt: timestamp('expires_at', { withTimezone: true }).notNull(),
    createdAt: timestamptz('created_at'),
  },
  (t) => [index('sessions_user_id_idx').on(t.userId)]
);

/** Global catalogue, shared by every tenant. Seeded by a migration. */
export const mealTypes = pgTable('meal_types', {
  id: serial('id').primaryKey(),
  name: text('name').notNull().unique(),
});

export const meals = pgTable(
  'meals',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    name: text('name').notNull(),
    ingredients: text('ingredients').array().notNull().default(sql`'{}'::text[]`),
    preparation: text('preparation'),
    date: date('date', { mode: 'string' }).notNull(),
    mealTypeId: integer('meal_type_id')
      .notNull()
      .references(() => mealTypes.id),
    responsibleId: uuid('responsible_id').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamptz('created_at'),
    updatedAt: timestamptz('updated_at'),
  },
  (t) => [index('meals_tenant_id_date_idx').on(t.tenantId, t.date)]
);

export const inventory = pgTable(
  'inventory',
  {
    id: serial('id').primaryKey(),
    tenantId: tenantId(),
    ingredientName: text('ingredient_name').notNull(),
    quantity: doublePrecision('quantity').notNull().default(0),
    unit: text('unit').notNull(),
    updatedAt: timestamptz('updated_at'),
  },
  (t) => [index('inventory_tenant_id_idx').on(t.tenantId)]
);

export const stores = pgTable(
  'stores',
  {
    id: serial('id').primaryKey(),
    tenantId: tenantId(),
    name: text('name').notNull(),
    color: text('color').notNull(),
    createdAt: timestamptz('created_at'),
  },
  (t) => [
    uniqueIndex('stores_tenant_id_name_idx').on(t.tenantId, sql`lower(${t.name})`),
    check('stores_color_check', sql`${t.color} in (${sql.raw(STORE_COLORS.map((c) => `'${c.value}'`).join(', '))})`),
  ]
);

export const shoppingList = pgTable(
  'shopping_list',
  {
    id: serial('id').primaryKey(),
    tenantId: tenantId(),
    ingredientName: text('ingredient_name').notNull(),
    quantity: doublePrecision('quantity').notNull().default(1),
    unit: text('unit').notNull(),
    /** Null means "no store". */
    storeId: integer('store_id').references(() => stores.id, { onDelete: 'set null' }),
    notes: text('notes').notNull().default(''),
    purchased: boolean('purchased').notNull().default(false),
    date: date('date', { mode: 'string' }),
    createdAt: timestamptz('created_at'),
  },
  (t) => [index('shopping_list_tenant_id_idx').on(t.tenantId)]
);
