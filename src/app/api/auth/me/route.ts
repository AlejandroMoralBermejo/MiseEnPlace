import { authRoute, json } from '@/server/http/route';

export const dynamic = 'force-dynamic';

export const GET = authRoute({}, async ({ user }) => json({ user }));
