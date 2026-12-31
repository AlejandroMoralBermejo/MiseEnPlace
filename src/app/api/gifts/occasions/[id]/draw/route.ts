import { notFound } from '@/server/errors';
import { authRoute, json } from '@/server/http/route';
import { giftDrawSchema } from '@/server/http/schemas';
import { drawOccasion, resetDraw } from '@/server/repos/gifts';

export const dynamic = 'force-dynamic';

export const POST = authRoute<typeof giftDrawSchema, { id: string }>(
  { id: 'uuid', body: giftDrawSchema },
  async ({ db, user, params, body }) => {
    const occasion = await drawOccasion(db, user, params.id, body.redo);
    if (!occasion) throw notFound();
    return json(occasion);
  }
);

export const DELETE = authRoute<never, { id: string }>({ id: 'uuid' }, async ({ db, user, params }) => {
  const occasion = await resetDraw(db, user, params.id);
  if (!occasion) throw notFound();
  return json(occasion);
});
