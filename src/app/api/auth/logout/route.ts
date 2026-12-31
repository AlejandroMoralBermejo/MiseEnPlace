import { destroySession } from '@/server/auth/session';
import { noContent, publicRoute } from '@/server/http/route';

export const dynamic = 'force-dynamic';

export const POST = publicRoute({}, async () => {
  await destroySession();
  return noContent();
});
