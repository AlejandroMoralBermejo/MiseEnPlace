import { notFound } from '@/server/errors';
import { authRoute, json, noContent } from '@/server/http/route';
import { storePatchSchema } from '@/server/http/schemas';
import { deleteStore, updateStore } from '@/server/repos/stores';

export const dynamic = 'force-dynamic';

export const PATCH = authRoute<typeof storePatchSchema, { id: string }>(
  { id: 'int', body: storePatchSchema },
  async ({ db, user, params, body }) => {
    const store = await updateStore(db, user.tenant_id, Number(params.id), body);
    if (!store) throw notFound();
    return json(store);
  }
);

export const DELETE = authRoute<never, { id: string }>({ id: 'int' }, async ({ db, user, params }) => {
  if (!(await deleteStore(db, user.tenant_id, Number(params.id)))) throw notFound();
  return noContent();
});
