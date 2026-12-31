import { z } from 'zod';
import { notFound } from '@/server/errors';
import { authRoute, json } from '@/server/http/route';
import { getOccasionWishes } from '@/server/repos/gifts';

export const dynamic = 'force-dynamic';

export const GET = authRoute<never, { id: string; memberId: string }>({ id: 'uuid' }, async ({ db, user, params }) => {
  // Only `[id]` is checked by the route helper.
  if (!z.guid().safeParse(params.memberId).success) throw notFound();
  const list = await getOccasionWishes(db, user, params.id, params.memberId);
  if (!list) throw notFound();
  return json(list);
});
