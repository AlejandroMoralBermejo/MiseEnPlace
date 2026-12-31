import { describe, expect, it } from 'vitest';
import { type Meal } from '@/types';
import { mealCountLabel, mealsForDay, mealTypeColor, memberName } from './meals';

const meal = (id: string, date: string, meal_type_id: number) => ({ id, date, meal_type_id }) as Meal;

describe('mealsForDay', () => {
  it('keeps only that day, ordered by meal type', () => {
    const meals = [meal('dinner', '2026-12-31', 3), meal('other', '2027-01-01', 1), meal('breakfast', '2026-12-31', 1)];
    expect(mealsForDay(meals, '2026-12-31').map((m) => m.id)).toEqual(['breakfast', 'dinner']);
  });
});

describe('mealTypeColor', () => {
  it('falls back to the first colour for an unknown type', () => {
    expect(mealTypeColor(99)).toBe(mealTypeColor(1));
  });
});

describe('memberName', () => {
  it('is null when nobody is assigned', () => {
    expect(memberName([{ id: 'a', full_name: 'Ana', created_at: '' }], null)).toBeNull();
    expect(memberName([{ id: 'a', full_name: 'Ana', created_at: '' }], 'a')).toBe('Ana');
  });
});

describe('mealCountLabel', () => {
  it('uses the singular for one meal', () => {
    expect(mealCountLabel(1)).toBe('1 comida');
    expect(mealCountLabel(0)).toBe('0 comidas');
  });
});
