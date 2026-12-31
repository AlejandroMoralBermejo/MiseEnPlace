import { authRoute, json } from '@/server/http/route';
import { getOverview } from '@/server/repos/gifts';

export const dynamic = 'force-dynamic';

export const GET = authRoute({}, async ({ db, user }) => json(await getOverview(db, user)));
