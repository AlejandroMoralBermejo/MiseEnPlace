import { authRoute, json } from '@/server/http/route';
import { storeCreateSchema } from '@/server/http/schemas';
import { createStore, listStores } from '@/server/repos/stores';

export const dynamic = 'force-dynamic';

export const GET = authRoute({}, async ({ db, user }) => json(await listStores(db, user.tenant_id)));

export const POST = authRoute({ body: storeCreateSchema }, async ({ db, user, body }) =>
  json(await createStore(db, user.tenant_id, body), 201)
);
