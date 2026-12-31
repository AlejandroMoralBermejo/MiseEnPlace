import { describe, expect, it } from 'vitest';
import { type ShoppingItem, type Store } from '@/types';
import { countForMeals, groupByStore, newShoppingRow, selectionState, toggleSelection } from './shopping';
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

describe('selection', () => {
  it('tells none, some and all apart', () => {
    expect(selectionState(new Set(), [1, 2])).toBe('none');
    expect(selectionState(new Set([1]), [1, 2])).toBe('some');
    expect(selectionState(new Set([1, 2, 3]), [1, 2])).toBe('all');
    expect(selectionState(new Set([1]), [])).toBe('none');
  });

  it('completes a partial selection and clears a full one, leaving the rest alone', () => {
    expect([...toggleSelection(new Set([1, 9]), [1, 2])].sort()).toEqual([1, 2, 9]);
    expect([...toggleSelection(new Set([1, 2, 9]), [1, 2])]).toEqual([9]);
  });
});

describe('store colours', () => {
  it('accepts only the palette', () => {
    expect(isStoreColor('#7A3FC4')).toBe(true);
    expect(isStoreColor('#000000')).toBe(false);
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
