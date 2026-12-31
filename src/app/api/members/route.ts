import { authRoute, json } from '@/server/http/route';
import { listMembers } from '@/server/repos/members';

export const dynamic = 'force-dynamic';

export const GET = authRoute({}, async ({ db, user }) => json(await listMembers(db, user.tenant_id)));
