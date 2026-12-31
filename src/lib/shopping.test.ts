import { describe, expect, it } from 'vitest';
import { type ShoppingItem } from '@/types';
import { countForMeals, groupByStore, newShoppingRow } from './shopping';

const item = (ingredient_name: string, store: string, notes = '') => ({ ingredient_name, store, notes }) as ShoppingItem;

describe('groupByStore', () => {
  it('merges spellings of a store and leaves items without one last', () => {
    const groups = groupByStore([
      item('Pan', ''),
      item('Arroz', 'Supermercado'),
      item('Peras', 'Frutería'),
      item('Uvas', ' frutería '),
    ]);
    expect(groups.map((group) => [group.store, group.items.map((i) => i.ingredient_name)])).toEqual([
      ['Frutería', ['Peras', 'Uvas']],
      ['Supermercado', ['Arroz']],
      ['Sin tienda', ['Pan']],
    ]);
  });
});

describe('countForMeals', () => {
  it('counts only items noted for those meals', () => {
    const items = [item('a', '', 'Para: Lentejas'), item('b', '', 'Para: Paella'), item('c', '')];
    expect(countForMeals(items, ['Lentejas '])).toBe(1);
  });
});

describe('newShoppingRow', () => {
  it('defaults to one unit at the supermarket', () => {
    expect(newShoppingRow('Leche', '2026-12-31')).toEqual({
      ingredient_name: 'Leche',
      quantity: 1,
      unit: 'unidades',
      store: 'Supermercado',
      notes: '',
      date: '2026-12-31',
    });
  });
});
