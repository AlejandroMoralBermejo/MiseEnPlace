import { type ShoppingItem, type Store } from '@/types';
import { sortStores } from './stores';

export const NO_STORE_LABEL = 'Sin tienda';

export interface StoreGroup {
  /** Null groups the items without a store. */
  store: Store | null;
  items: ShoppingItem[];
}

export const newShoppingRow = (ingredient_name: string, date: string, store_id: number | null = null) => ({
  ingredient_name,
  quantity: 1,
  unit: 'unidades',
  store_id,
  notes: '',
  date,
});

/** One group per store with items, by name; items without a (known) store go last. */
export function groupByStore(items: ShoppingItem[], stores: Store[]): StoreGroup[] {
  const known = new Set(stores.map((store) => store.id));
  const groups: StoreGroup[] = sortStores(stores).map((store) => ({
    store,
    items: items.filter((item) => item.store_id === store.id),
  }));
  groups.push({ store: null, items: items.filter((item) => item.store_id === null || !known.has(item.store_id)) });
  return groups.filter((group) => group.items.length > 0);
}

export type SelectionState = 'none' | 'some' | 'all';

export function selectionState(selected: ReadonlySet<number>, ids: number[]): SelectionState {
  const count = ids.filter((id) => selected.has(id)).length;
  if (count === 0) return 'none';
  return count === ids.length ? 'all' : 'some';
}

/** Selects every id, or clears them all when they are already selected. */
export function toggleSelection(selected: ReadonlySet<number>, ids: number[]): Set<number> {
  const next = new Set(selected);
  const clear = selectionState(selected, ids) === 'all';
  for (const id of ids) {
    if (clear) next.delete(id);
    else next.add(id);
  }
  return next;
}

// Items added from a meal carry "Para: <meal>" in their notes.
export function countForMeals(items: ShoppingItem[], mealNames: string[]): number {
  const notes = new Set(mealNames.map((name) => `Para: ${name.trim()}`));
  return items.filter((item) => notes.has(item.notes)).length;
}
