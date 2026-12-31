import { notFound } from '@/server/errors';
import { authRoute, json } from '@/server/http/route';
import { accountSchema } from '@/server/http/schemas';
import { updateFullName } from '@/server/repos/account';

export const dynamic = 'force-dynamic';

export const PATCH = authRoute({ body: accountSchema }, async ({ db, user, body }) => {
  const updated = await updateFullName(db, user.tenant_id, user.id, body.full_name);
  if (!updated) throw notFound();
  return json({ user: updated });
});
