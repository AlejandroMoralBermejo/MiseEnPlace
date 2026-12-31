import { authRoute, json } from '@/server/http/route';
import { listMealTypes } from '@/server/repos/mealTypes';

export const dynamic = 'force-dynamic';

export const GET = authRoute({}, async ({ db }) => json(await listMealTypes(db)));
