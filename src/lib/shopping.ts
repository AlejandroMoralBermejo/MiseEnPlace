import { type ShoppingItem } from '@/types';

export const DEFAULT_STORE = 'Supermercado';
const NO_STORE = 'Sin tienda';

export interface StoreGroup {
  store: string;
  items: ShoppingItem[];
}

export const newShoppingRow = (ingredient_name: string, date: string) => ({
  ingredient_name,
  quantity: 1,
  unit: 'unidades',
  store: DEFAULT_STORE,
  notes: '',
  date,
});

// The store is free text, so "Frutería" and "frutería " are one group.
export function groupByStore(items: ShoppingItem[]): StoreGroup[] {
  const groups = new Map<string, StoreGroup>();
  for (const item of items) {
    const store = item.store?.trim() || NO_STORE;
    const key = store.toLocaleLowerCase('es');
    const group = groups.get(key);
    if (group) group.items.push(item);
    else groups.set(key, { store, items: [item] });
  }
  const rank = (group: StoreGroup) => (group.store === NO_STORE ? 1 : 0);
  return [...groups.values()].sort((a, b) => rank(a) - rank(b) || a.store.localeCompare(b.store, 'es'));
}

// Items added from a meal carry "Para: <meal>" in their notes.
export function countForMeals(items: ShoppingItem[], mealNames: string[]): number {
  const notes = new Set(mealNames.map((name) => `Para: ${name.trim()}`));
  return items.filter((item) => notes.has(item.notes)).length;
}
