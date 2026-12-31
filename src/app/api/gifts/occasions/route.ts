import { authRoute, json } from '@/server/http/route';
import { occasionCreateSchema } from '@/server/http/schemas';
import { createOccasion } from '@/server/repos/gifts';

export const dynamic = 'force-dynamic';

export const POST = authRoute({ body: occasionCreateSchema }, async ({ db, user, body }) =>
  json(await createOccasion(db, user, body), 201)
);
