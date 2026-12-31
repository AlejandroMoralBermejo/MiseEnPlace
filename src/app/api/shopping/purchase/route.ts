import { authRoute, json } from '@/server/http/route';
import { movePurchasedToInventory } from '@/server/repos/shopping';

export const dynamic = 'force-dynamic';

export const POST = authRoute({}, async ({ db, user }) =>
  json({ count: await movePurchasedToInventory(db, user.tenant_id) })
);
