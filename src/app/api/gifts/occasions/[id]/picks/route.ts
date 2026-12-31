import { authRoute, noContent } from '@/server/http/route';
import { giftPickSchema } from '@/server/http/schemas';
import { pickWish } from '@/server/repos/gifts';

export const dynamic = 'force-dynamic';

export const POST = authRoute<typeof giftPickSchema, { id: string }>(
  { id: 'uuid', body: giftPickSchema },
  async ({ db, user, params, body }) => {
    await pickWish(db, user, params.id, body.wish_id);
    return noContent();
  }
);
