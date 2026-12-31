import { z } from 'zod';
import { MAX_PRICE, OCCASION_KINDS, WISH_KINDS, webUrl } from '../../lib/gifts';
import { STORE_COLOR_VALUES } from '../../lib/stores';
import { TASK_REPEATS } from '../../lib/tasks';
import { isAllowedPushEndpoint, MAX_ENDPOINT_LENGTH } from '../push/endpoint';

// Postgres rejects NUL characters in text.
const clean = (max: number) =>
  z
    .string()
    .max(max)
    .refine((value) => !value.includes('\0'));

const name = z.string().trim().pipe(clean(200).min(1));
const unit = name;
const longText = clean(5000);
const quantity = z.number().min(0).max(1_000_000);

export const isoDate = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const time = Date.parse(`${value}T00:00:00Z`);
    // Rejects rolled-over days such as 2026-02-30; Postgres has no year zero.
    return !Number.isNaN(time) && new Date(time).toISOString().startsWith(value) && !value.startsWith('0000');
  });

const newPassword = z
  .string()
  .min(12, 'La contraseña debe tener al menos 12 caracteres')
  .max(200, 'La contraseña es demasiado larga');

export const loginSchema = z.object({ email: clean(254), password: z.string().max(200) });

export const registerSchema = z.object({
  tenant_name: name,
  full_name: name,
  email: z.string().trim().max(254).pipe(z.email('El correo no es válido')),
  password: newPassword,
});

export const accountSchema = z.object({ full_name: name });

export const houseSchema = z.object({ name });

// What the URL may point to is checked where it is fetched (server/net/safe-fetch).
export const linkPreviewSchema = z.object({ url: z.string().trim().min(1).max(2048) });

export const houseMemberSchema = z.object({
  full_name: name,
  email: z.string().trim().max(254).pipe(z.email('El correo no es válido')),
  password: newPassword,
});

export const houseMemberPasswordSchema = z.object({ password: newPassword });

export const passwordSchema = z.object({ current_password: z.string().max(200), new_password: newPassword });

export const mealSchema = z.object({
  name,
  ingredients: z
    .array(z.string().trim().pipe(clean(200)))
    .max(100)
    .transform((list) => list.filter(Boolean)),
  preparation: longText.nullable(),
  date: isoDate,
  meal_type_id: z.number().int().min(1).max(2_147_483_647),
  responsible_id: z.guid().nullable(),
});

export const mealRangeSchema = z.object({ from: isoDate, to: isoDate });

export const inventorySchema = z.object({
  ingredient_name: name,
  quantity,
  unit,
  // Omitted keeps the stored minimum; null removes the warning.
  min_quantity: quantity.nullable().optional(),
});

const serialId = z.number().int().min(1).max(2_147_483_647);

const storeFields = {
  name,
  color: z.enum(STORE_COLOR_VALUES, 'Color no válido'),
};

export const storeCreateSchema = z.object(storeFields);

export const storePatchSchema = z
  .object(storeFields)
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, 'No hay nada que cambiar');

export const MAX_BULK_IDS = 500;

export const shoppingBulkSchema = z.object({
  action: z.enum(['purchase', 'delete']),
  ids: z
    .array(serialId)
    .min(1, 'No hay nada seleccionado')
    .max(MAX_BULK_IDS, `Como máximo ${MAX_BULK_IDS} artículos a la vez`),
});

const shoppingFields = {
  ingredient_name: name,
  quantity,
  unit,
  store_id: serialId.nullable(),
  notes: longText,
  // Omitted keeps the stored photo; null removes it.
  photo_id: z.guid().nullable().optional(),
};

export const shoppingCreateSchema = z.object({
  items: z
    .array(z.object({ ...shoppingFields, date: isoDate.nullable() }))
    .min(1)
    .max(100),
});

export const shoppingPatchSchema = z
  .object({ ...shoppingFields, purchased: z.boolean() })
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, 'No hay nada que cambiar');

// The caller's local day: no time zone is more than a day away from UTC, plus a day of clock drift.
const clientToday = isoDate.refine(
  (value) => Math.abs(Date.parse(`${value}T00:00:00Z`) - Date.now()) < 3 * 86_400_000,
  'La fecha de tu dispositivo no es correcta'
);

const taskFields = {
  title: name,
  assignee_id: z.guid().nullable(),
  due_date: isoDate.nullable(),
  repeat: z.enum(TASK_REPEATS),
};

export const taskCreateSchema = z.object(taskFields);

export const taskPatchSchema = z
  .object(taskFields)
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, 'No hay nada que cambiar');

export const taskListSchema = z.object({ today: clientToday });

export const taskCompleteSchema = z.object({ today: clientToday });

const pushEndpoint = z.string().min(1).max(MAX_ENDPOINT_LENGTH);
const base64Url = (min: number, max: number) => z.string().regex(/^[A-Za-z0-9_-]+={0,2}$/).min(min).max(max);

export const pushSubscribeSchema = z.object({
  // The server will make requests to this URL: only real push services get through.
  endpoint: pushEndpoint.refine(isAllowedPushEndpoint, 'Este servicio de avisos no está admitido'),
  // A P-256 public point (65 bytes) and a secret of 16.
  keys: z.object({ p256dh: base64Url(87, 88), auth: base64Url(22, 24) }),
});

export const pushEndpointSchema = z.object({ endpoint: pushEndpoint });

export const pushPreferencesSchema = z
  .object({ endpoint: pushEndpoint, notify_assigned: z.boolean().optional(), notify_daily: z.boolean().optional() })
  .refine((body) => body.notify_assigned !== undefined || body.notify_daily !== undefined, 'No hay nada que cambiar');

// Only http(s): a "javascript:" link would run in the app of whoever tapped it.
const link = z
  .string()
  .trim()
  .pipe(clean(2000))
  .refine((value) => webUrl(value) !== null, 'El enlace debe empezar por http:// o https://')
  .transform((value) => webUrl(value)!);

const wishFields = {
  name,
  description: longText,
  price: z.number().min(0).max(MAX_PRICE).nullable(),
  url: link.nullable(),
  // Omitted keeps the stored photo; null removes it.
  photo_id: z.guid().nullable().optional(),
};

export const wishCreateSchema = z.object({ kind: z.enum(WISH_KINDS), ...wishFields });

export const wishPatchSchema = z
  .object(wishFields)
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, 'No hay nada que cambiar');

const participantIds = z.array(z.guid()).max(100);

export const occasionCreateSchema = z.object({
  name,
  kind: z.enum(OCCASION_KINDS),
  date: isoDate.nullable(),
  honoree_id: z.guid().nullable().optional(),
  participant_ids: participantIds.optional(),
});

export const occasionPatchSchema = z
  .object({ name, date: isoDate.nullable(), participant_ids: participantIds })
  .partial()
  .refine((patch) => Object.keys(patch).length > 0, 'No hay nada que cambiar');

export const giftDrawSchema = z.object({ redo: z.boolean().optional() });

export const giftPickSchema = z.object({ wish_id: z.guid() });
