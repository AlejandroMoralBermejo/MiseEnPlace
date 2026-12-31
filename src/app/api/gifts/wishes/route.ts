import { authRoute, json } from '@/server/http/route';
import { wishCreateSchema } from '@/server/http/schemas';
import { createWish, listMyWishes } from '@/server/repos/gifts';

export const dynamic = 'force-dynamic';

export const GET = authRoute({}, async ({ db, user }) => json(await listMyWishes(db, user)));

export const POST = authRoute({ body: wishCreateSchema }, async ({ db, user, body }) =>
  json(await createWish(db, user, body), 201)
);
