import { notFound } from '@/server/errors';
import { authRoute, json } from '@/server/http/route';
import { getMemberWishes } from '@/server/repos/gifts';

export const dynamic = 'force-dynamic';

export const GET = authRoute<never, { id: string }>({ id: 'uuid' }, async ({ db, user, params }) => {
  const list = await getMemberWishes(db, user, params.id);
  if (!list) throw notFound();
  return json(list);
});
