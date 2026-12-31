import { sql } from 'drizzle-orm';
import { OCCASION_KINDS, WISH_KINDS } from '../../lib/gifts';
import { STORE_COLORS } from '../../lib/stores';
import { TASK_REPEATS } from '../../lib/tasks';
import { IMAGE_MIMES } from '../../lib/uploads';
import {
  type AnyPgColumn,
  boolean,
  check,
  date,
  doublePrecision,
  index,
  integer,
  pgTable,
  primaryKey,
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
    /** Stock at or below this is "running low". Null means no warning. */
    minQuantity: doublePrecision('min_quantity'),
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

/**
 * One image on disk, named after `id`. Rows that reference it own it: they must delete it
 * when they let go of it (see repos/uploads.ts and scripts/cleanup-uploads.mjs).
 */
export const uploads = pgTable(
  'uploads',
  {
    id: uuid('id').primaryKey(),
    tenantId: tenantId(),
    mime: text('mime', { enum: [...IMAGE_MIMES] }).notNull(),
    size: integer('size').notNull(),
    createdBy: uuid('created_by').references(() => users.id, { onDelete: 'set null' }),
    createdAt: timestamptz('created_at'),
  },
  (t) => [
    index('uploads_tenant_id_idx').on(t.tenantId),
    check('uploads_mime_check', sql`${t.mime} in (${sql.raw(IMAGE_MIMES.map((m) => `'${m}'`).join(', '))})`),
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
    photoId: uuid('photo_id').references(() => uploads.id, { onDelete: 'set null' }),
    createdAt: timestamptz('created_at'),
  },
  (t) => [
    index('shopping_list_tenant_id_idx').on(t.tenantId),
    // One item per upload: letting go of a photo deletes its file.
    uniqueIndex('shopping_list_photo_id_idx').on(t.photoId),
  ]
);

const userRef = (name: string) => uuid(name).references(() => users.id, { onDelete: 'set null' });

export const tasks = pgTable(
  'tasks',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    title: text('title').notNull(),
    /** Null means anyone. */
    assigneeId: userRef('assignee_id'),
    dueDate: date('due_date', { mode: 'string' }),
    repeat: text('repeat', { enum: [...TASK_REPEATS] }).notNull().default('none'),
    doneAt: timestamp('done_at', { withTimezone: true }),
    /** The day it was ticked, in the time zone of whoever ticked it. */
    doneOn: date('done_on', { mode: 'string' }),
    doneBy: userRef('done_by'),
    /** True when ticking it gave it its assignee, so un-ticking takes that back. */
    claimed: boolean('claimed').notNull().default(false),
    /** The occurrence that ticking this repeating task created. */
    nextTaskId: uuid('next_task_id').references((): AnyPgColumn => tasks.id, { onDelete: 'set null' }),
    createdBy: userRef('created_by'),
    createdAt: timestamptz('created_at'),
  },
  (t) => [
    index('tasks_tenant_id_done_on_idx').on(t.tenantId, t.doneOn),
    check('tasks_repeat_check', sql`${t.repeat} in (${sql.raw(TASK_REPEATS.map((r) => `'${r}'`).join(', '))})`),
  ]
);

const inList = (values: readonly string[]) => sql.raw(values.map((v) => `'${v}'`).join(', '));

/** An entry of someone's wish list: something they want, or something better avoided. */
export const wishes = pgTable(
  'wishes',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    ownerId: uuid('owner_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    kind: text('kind', { enum: [...WISH_KINDS] }).notNull(),
    name: text('name').notNull(),
    description: text('description').notNull().default(''),
    /** Approximate, in euros. */
    price: doublePrecision('price'),
    url: text('url'),
    photoId: uuid('photo_id').references(() => uploads.id, { onDelete: 'set null' }),
    createdAt: timestamptz('created_at'),
  },
  (t) => [
    index('wishes_tenant_id_owner_id_idx').on(t.tenantId, t.ownerId),
    uniqueIndex('wishes_photo_id_idx').on(t.photoId),
    check('wishes_kind_check', sql`${t.kind} in (${inList(WISH_KINDS)})`),
    check('wishes_url_check', sql`${t.url} ~* '^https?://'`),
  ]
);

export const giftOccasions = pgTable(
  'gift_occasions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    name: text('name').notNull(),
    kind: text('kind', { enum: [...OCCASION_KINDS] }).notNull(),
    date: date('date', { mode: 'string' }),
    /** Only for a birthday: who receives. */
    honoreeId: uuid('honoree_id').references(() => users.id, { onDelete: 'cascade' }),
    createdBy: userRef('created_by'),
    createdAt: timestamptz('created_at'),
  },
  (t) => [
    index('gift_occasions_tenant_id_idx').on(t.tenantId),
    check('gift_occasions_kind_check', sql`${t.kind} in (${inList(OCCASION_KINDS)})`),
    check('gift_occasions_honoree_check', sql`(${t.kind} = 'birthday') = (${t.honoreeId} is not null)`),
  ]
);

/** Secret santa only. The draw is done when every participant has a recipient (see repos/gifts.ts). */
export const giftParticipants = pgTable(
  'gift_participants',
  {
    occasionId: uuid('occasion_id')
      .notNull()
      .references(() => giftOccasions.id, { onDelete: 'cascade' }),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    recipientId: userRef('recipient_id'),
  },
  (t) => [
    primaryKey({ columns: [t.occasionId, t.userId] }),
    uniqueIndex('gift_participants_recipient_idx').on(t.occasionId, t.recipientId),
    check('gift_participants_recipient_check', sql`${t.recipientId} <> ${t.userId}`),
  ]
);

/** "I'm giving this one". The primary key makes a wish takeable once. Never shown to its owner. */
export const giftPicks = pgTable(
  'gift_picks',
  {
    wishId: uuid('wish_id')
      .primaryKey()
      .references(() => wishes.id, { onDelete: 'cascade' }),
    occasionId: uuid('occasion_id')
      .notNull()
      .references(() => giftOccasions.id, { onDelete: 'cascade' }),
    pickerId: uuid('picker_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    createdAt: timestamptz('created_at'),
  },
  (t) => [index('gift_picks_occasion_id_idx').on(t.occasionId), index('gift_picks_picker_id_idx').on(t.pickerId)]
);

/** One browser that asked for Web Push notifications (see server/push). */
export const pushSubscriptions = pgTable(
  'push_subscriptions',
  {
    id: uuid('id').primaryKey().defaultRandom(),
    tenantId: tenantId(),
    userId: uuid('user_id')
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    /** A capability URL of the browser's push service: never logged. */
    endpoint: text('endpoint').notNull().unique(),
    p256dh: text('p256dh').notNull(),
    auth: text('auth').notNull(),
    notifyAssigned: boolean('notify_assigned').notNull().default(true),
    notifyDaily: boolean('notify_daily').notNull().default(true),
    createdAt: timestamptz('created_at'),
    lastSuccessAt: timestamp('last_success_at', { withTimezone: true }),
  },
  (t) => [index('push_subscriptions_user_id_idx').on(t.userId)]
);

/** Claims a scheduled run, so each kind is sent at most once a day. */
export const notificationRuns = pgTable(
  'notification_runs',
  {
    kind: text('kind').notNull(),
    day: date('day', { mode: 'string' }).notNull(),
  },
  (t) => [primaryKey({ columns: [t.kind, t.day] })]
);
