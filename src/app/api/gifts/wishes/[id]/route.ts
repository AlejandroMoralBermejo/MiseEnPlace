import { notFound } from '@/server/errors';
import { authRoute, json, noContent } from '@/server/http/route';
import { wishPatchSchema } from '@/server/http/schemas';
import { deleteWish, updateWish } from '@/server/repos/gifts';

export const dynamic = 'force-dynamic';

export const PATCH = authRoute<typeof wishPatchSchema, { id: string }>(
  { id: 'uuid', body: wishPatchSchema },
  async ({ db, user, params, body }) => {
    const wish = await updateWish(db, user, params.id, body);
    if (!wish) throw notFound();
    return json(wish);
  }
);

export const DELETE = authRoute<never, { id: string }>({ id: 'uuid' }, async ({ db, user, params }) => {
  if (!(await deleteWish(db, user, params.id))) throw notFound();
  return noContent();
});
