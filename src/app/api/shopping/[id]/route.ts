import { notFound } from '@/server/errors';
import { authRoute, json, noContent } from '@/server/http/route';
import { shoppingPatchSchema } from '@/server/http/schemas';
import { deleteShoppingItem, updateShoppingItem } from '@/server/repos/shopping';

export const dynamic = 'force-dynamic';

export const PATCH = authRoute<typeof shoppingPatchSchema, { id: string }>(
  { id: 'int', body: shoppingPatchSchema },
  async ({ db, user, params, body }) => {
    const item = await updateShoppingItem(db, user.tenant_id, Number(params.id), body);
    if (!item) throw notFound();
    return json(item);
  }
);

export const DELETE = authRoute<never, { id: string }>({ id: 'int' }, async ({ db, user, params }) => {
  if (!(await deleteShoppingItem(db, user.tenant_id, Number(params.id)))) throw notFound();
  return noContent();
});
