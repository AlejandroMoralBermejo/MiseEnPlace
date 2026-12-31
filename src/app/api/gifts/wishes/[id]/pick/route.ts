import { notFound } from '@/server/errors';
import { authRoute, noContent } from '@/server/http/route';
import { unpickWish } from '@/server/repos/gifts';

export const dynamic = 'force-dynamic';

export const DELETE = authRoute<never, { id: string }>({ id: 'uuid' }, async ({ db, user, params }) => {
  if (!(await unpickWish(db, user, params.id))) throw notFound();
  return noContent();
});
