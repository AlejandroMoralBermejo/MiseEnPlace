import { authRoute, json } from '@/server/http/route';
import { shoppingBulkSchema } from '@/server/http/schemas';
import { deleteShoppingItems, purchaseShoppingItems } from '@/server/repos/shopping';

export const dynamic = 'force-dynamic';

export const POST = authRoute({ body: shoppingBulkSchema }, async ({ db, user, body }) => {
  const run = body.action === 'delete' ? deleteShoppingItems : purchaseShoppingItems;
  return json({ count: await run(db, user.tenant_id, body.ids) });
});
