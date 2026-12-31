import { AppError } from '@/server/errors';
import { authRoute, json } from '@/server/http/route';
import { shoppingCreateSchema } from '@/server/http/schemas';
import { addShoppingItems, deletePurchased, listShopping } from '@/server/repos/shopping';

export const dynamic = 'force-dynamic';

const badFilter = () => new AppError(400, 'BAD_FILTER', 'Parámetro purchased no válido');

export const GET = authRoute({}, async ({ request, db, user }) => {
  const value = new URL(request.url).searchParams.get('purchased');
  if (value !== null && value !== 'true' && value !== 'false') throw badFilter();
  return json(await listShopping(db, user.tenant_id, value === null ? undefined : value === 'true'));
});

export const POST = authRoute({ body: shoppingCreateSchema }, async ({ db, user, body }) =>
  json(await addShoppingItems(db, user.tenant_id, body.items), 201)
);

// Only clears purchased items: there is deliberately no way to empty the whole list.
export const DELETE = authRoute({}, async ({ request, db, user }) => {
  if (new URL(request.url).searchParams.get('purchased') !== 'true') throw badFilter();
  return json({ deleted: await deletePurchased(db, user.tenant_id) });
});
