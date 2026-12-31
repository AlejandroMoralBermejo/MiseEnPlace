import { and, asc, eq, gte, lte } from 'drizzle-orm';
import type { Db } from '../db/client';
import { mealTypes, meals, users } from '../db/schema';
import { AppError } from '../errors';

export interface MealInput {
  name: string;
  ingredients: string[];
  preparation: string | null;
  date: string;
  meal_type_id: number;
  responsible_id: string | null;
}

function toMeal(row: typeof meals.$inferSelect) {
  return {
    id: row.id,
    name: row.name,
    ingredients: row.ingredients,
    preparation: row.preparation,
    date: row.date,
    meal_type_id: row.mealTypeId,
    responsible_id: row.responsibleId,
    created_at: row.createdAt.toISOString(),
    updated_at: row.updatedAt.toISOString(),
  };
}

function toValues(input: MealInput) {
  return {
    name: input.name,
    ingredients: input.ingredients,
    preparation: input.preparation,
    date: input.date,
    mealTypeId: input.meal_type_id,
    responsibleId: input.responsible_id,
  };
}

const byId = (tenantId: string, id: string) => and(eq(meals.tenantId, tenantId), eq(meals.id, id));

/** The foreign keys alone would accept a user of another tenant. */
async function assertReferences(db: Db, tenantId: string, input: MealInput) {
  const [type] = await db.select({ id: mealTypes.id }).from(mealTypes).where(eq(mealTypes.id, input.meal_type_id));
  if (!type) throw new AppError(400, 'INVALID_MEAL_TYPE', 'Tipo de comida no válido');

  if (input.responsible_id === null) return;
  const [user] = await db
    .select({ id: users.id })
    .from(users)
    .where(and(eq(users.tenantId, tenantId), eq(users.id, input.responsible_id)));
  if (!user) throw new AppError(400, 'INVALID_RESPONSIBLE', 'Responsable no válido');
}

export async function listMeals(db: Db, tenantId: string, from: string, to: string) {
  const rows = await db
    .select()
    .from(meals)
    .where(and(eq(meals.tenantId, tenantId), gte(meals.date, from), lte(meals.date, to)))
    .orderBy(asc(meals.date), asc(meals.mealTypeId), asc(meals.createdAt), asc(meals.id));
  return rows.map(toMeal);
}

export async function createMeal(db: Db, tenantId: string, input: MealInput) {
  await assertReferences(db, tenantId, input);
  const [row] = await db
    .insert(meals)
    .values({ ...toValues(input), tenantId })
    .returning();
  return toMeal(row);
}

/** Null when the meal does not exist in this tenant. */
export async function updateMeal(db: Db, tenantId: string, id: string, input: MealInput) {
  await assertReferences(db, tenantId, input);
  const [row] = await db
    .update(meals)
    .set({ ...toValues(input), updatedAt: new Date() })
    .where(byId(tenantId, id))
    .returning();
  return row ? toMeal(row) : null;
}

export async function deleteMeal(db: Db, tenantId: string, id: string): Promise<boolean> {
  const rows = await db.delete(meals).where(byId(tenantId, id)).returning({ id: meals.id });
  return rows.length > 0;
}
