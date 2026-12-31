import { notFound } from '@/server/errors';
import { authRoute, json, noContent } from '@/server/http/route';
import { occasionPatchSchema } from '@/server/http/schemas';
import { deleteOccasion, getOccasion, updateOccasion } from '@/server/repos/gifts';

export const dynamic = 'force-dynamic';

export const GET = authRoute<never, { id: string }>({ id: 'uuid' }, async ({ db, user, params }) => {
  const occasion = await getOccasion(db, user, params.id);
  if (!occasion) throw notFound();
  return json(occasion);
});

export const PATCH = authRoute<typeof occasionPatchSchema, { id: string }>(
  { id: 'uuid', body: occasionPatchSchema },
  async ({ db, user, params, body }) => {
    const occasion = await updateOccasion(db, user, params.id, body);
    if (!occasion) throw notFound();
    return json(occasion);
  }
);

export const DELETE = authRoute<never, { id: string }>({ id: 'uuid' }, async ({ db, user, params }) => {
  if (!(await deleteOccasion(db, user, params.id))) throw notFound();
  return noContent();
});
