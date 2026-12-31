import { notFound } from '@/server/errors';
import { authRoute, json, noContent } from '@/server/http/route';
import { inventorySchema } from '@/server/http/schemas';
import { deleteInventoryItem, updateInventoryItem } from '@/server/repos/inventory';

export const dynamic = 'force-dynamic';

export const PATCH = authRoute<typeof inventorySchema, { id: string }>(
  { id: 'int', body: inventorySchema },
  async ({ db, user, params, body }) => {
    const item = await updateInventoryItem(db, user.tenant_id, Number(params.id), body);
    if (!item) throw notFound();
    return json(item);
  }
);

export const DELETE = authRoute<never, { id: string }>({ id: 'int' }, async ({ db, user, params }) => {
  if (!(await deleteInventoryItem(db, user.tenant_id, Number(params.id)))) throw notFound();
  return noContent();
});
