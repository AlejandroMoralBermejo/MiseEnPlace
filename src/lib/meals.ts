import { type Meal, type Member } from '@/types';

const MEAL_TYPE_COLORS: Record<number, string> = {
  1: 'bg-meal-1',
  2: 'bg-meal-2',
  3: 'bg-meal-3',
  4: 'bg-meal-4',
  5: 'bg-meal-5',
};

export const mealTypeColor = (typeId: number): string => MEAL_TYPE_COLORS[typeId] ?? MEAL_TYPE_COLORS[1];

export const memberName = (members: Member[], id: string | null): string | null =>
  members.find((member) => member.id === id)?.full_name ?? null;

// Breakfast first: meal type ids follow the order of the day.
export const mealsForDay = (meals: Meal[], dateKey: string): Meal[] =>
  meals.filter((meal) => meal.date === dateKey).sort((a, b) => a.meal_type_id - b.meal_type_id);

export const mealCountLabel = (count: number): string => `${count} ${count === 1 ? 'comida' : 'comidas'}`;
