import { authRoute, json, noContent } from '@/server/http/route';
import { houseSchema } from '@/server/http/schemas';
import { getHouse, renameHouse } from '@/server/repos/house';

export const dynamic = 'force-dynamic';

export const GET = authRoute({}, async ({ db, user }) => json(await getHouse(db, user.tenant_id)));

export const PATCH = authRoute({ body: houseSchema }, async ({ db, user, body }) => {
  await renameHouse(db, user, body.name);
  return noContent();
});
