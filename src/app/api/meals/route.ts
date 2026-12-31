import { authRoute, json, parse } from '@/server/http/route';
import { mealRangeSchema, mealSchema } from '@/server/http/schemas';
import { createMeal, listMeals } from '@/server/repos/meals';

export const dynamic = 'force-dynamic';

export const GET = authRoute({}, async ({ request, db, user }) => {
  const { from, to } = parse(mealRangeSchema, Object.fromEntries(new URL(request.url).searchParams));
  return json(await listMeals(db, user.tenant_id, from, to));
});

export const POST = authRoute({ body: mealSchema }, async ({ db, user, body }) =>
  json(await createMeal(db, user.tenant_id, body), 201)
);
