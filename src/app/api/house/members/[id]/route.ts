import { authRoute, noContent } from '@/server/http/route';
import { removeMember } from '@/server/repos/house';

export const dynamic = 'force-dynamic';

export const DELETE = authRoute<never, { id: string }>({ id: 'uuid' }, async ({ db, user, params }) => {
  await removeMember(db, user, params.id);
  return noContent();
});
