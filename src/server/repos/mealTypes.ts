import { asc } from 'drizzle-orm';
import type { Db } from '../db/client';
import { mealTypes } from '../db/schema';

/** Meal types are global, so this is the one query without a tenant filter. */
export async function listMealTypes(db: Db) {
  return db.select().from(mealTypes).orderBy(asc(mealTypes.id));
}
