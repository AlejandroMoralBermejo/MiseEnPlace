import { notFound } from '@/server/errors';
import { authRoute, json, noContent } from '@/server/http/route';
import { mealSchema } from '@/server/http/schemas';
import { deleteMeal, updateMeal } from '@/server/repos/meals';

export const dynamic = 'force-dynamic';

export const PATCH = authRoute<typeof mealSchema, { id: string }>(
  { id: 'uuid', body: mealSchema },
  async ({ db, user, params, body }) => {
    const meal = await updateMeal(db, user.tenant_id, params.id, body);
    if (!meal) throw notFound();
    return json(meal);
  }
);

export const DELETE = authRoute<never, { id: string }>({ id: 'uuid' }, async ({ db, user, params }) => {
  if (!(await deleteMeal(db, user.tenant_id, params.id))) throw notFound();
  return noContent();
});
