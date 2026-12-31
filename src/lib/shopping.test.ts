import { describe, expect, it } from 'vitest';
import { type ShoppingItem, type Store } from '@/types';
import { countForMeals, groupByStore, newShoppingRow } from './shopping';
import { isStoreColor, nextStoreColor, STORE_COLOR_VALUES } from './stores';

const item = (ingredient_name: string, store_id: number | null, notes = '') =>
  ({ ingredient_name, store_id, notes }) as ShoppingItem;
const store = (id: number, name: string, color = '#C2470A'): Store => ({ id, name, color });

describe('groupByStore', () => {
  it('orders stores by name, skips empty ones and leaves items without one last', () => {
    const groups = groupByStore(
      // Store 9 is gone: its item must not disappear from the list.
      [item('Pan', null), item('Arroz', 1), item('Peras', 2), item('Clavos', 9)],
      [store(1, 'Súper'), store(2, 'Frutería'), store(3, 'Vacía')]
    );
    expect(groups.map((group) => [group.store?.name ?? null, group.items.map((i) => i.ingredient_name)])).toEqual([
      ['Frutería', ['Peras']],
      ['Súper', ['Arroz']],
      [null, ['Pan', 'Clavos']],
    ]);
  });
});

describe('store colours', () => {
  it('accepts only the palette', () => {
    expect(isStoreColor('#7A3FC4')).toBe(true);
    expect(isStoreColor('#000000')).toBe(false);
  });

  it('offers twelve distinct colours that keep white text readable', () => {
    const luminance = (hex: string) =>
      [1, 3, 5]
        .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
        .map((v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
        .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0);
    expect(new Set(STORE_COLOR_VALUES).size).toBe(12);
    for (const color of STORE_COLOR_VALUES) expect(1.05 / (luminance(color) + 0.05)).toBeGreaterThanOrEqual(4.5);
  });

  it('proposes an unused colour, then rotates', () => {
    expect(nextStoreColor([store(1, 'a', STORE_COLOR_VALUES[0])])).toBe(STORE_COLOR_VALUES[1]);
    const all = STORE_COLOR_VALUES.map((color, i) => store(i + 1, color, color));
    expect(nextStoreColor(all)).toBe(STORE_COLOR_VALUES[0]);
  });
});

describe('countForMeals', () => {
  it('counts only items noted for those meals', () => {
    const items = [item('a', null, 'Para: Lentejas'), item('b', null, 'Para: Paella'), item('c', null)];
    expect(countForMeals(items, ['Lentejas '])).toBe(1);
  });
});

describe('newShoppingRow', () => {
  it('defaults to one unit and no store', () => {
    expect(newShoppingRow('Leche', '2026-12-31')).toEqual({
      ingredient_name: 'Leche',
      quantity: 1,
      unit: 'unidades',
      store_id: null,
      notes: '',
      date: '2026-12-31',
    });
  });

  it('takes the store it is given', () => {
    expect(newShoppingRow('Leche', '2026-12-31', 4).store_id).toBe(4);
  });
});
