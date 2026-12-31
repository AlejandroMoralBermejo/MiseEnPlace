import { authRoute, json } from '@/server/http/route';
import { inventorySchema } from '@/server/http/schemas';
import { createInventoryItem, listInventory } from '@/server/repos/inventory';

export const dynamic = 'force-dynamic';

export const GET = authRoute({}, async ({ db, user }) => json(await listInventory(db, user.tenant_id)));

export const POST = authRoute({ body: inventorySchema }, async ({ db, user, body }) =>
  json(await createInventoryItem(db, user.tenant_id, body), 201)
);
