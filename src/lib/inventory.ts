import { type InventoryItem, type ShoppingItem } from '@/types';
import { cleanName } from './format';

// One tap of the stepper. Rounded so 0.1 + 1 does not show as 1.1000000000000001.
export function stepQuantity(quantity: number, delta: 1 | -1): number {
  return Math.max(0, Math.round((quantity + delta) * 1000) / 1000);
}

export const isLow = (item: Pick<InventoryItem, 'quantity' | 'min_quantity'>): boolean =>
  item.min_quantity !== null && item.quantity <= item.min_quantity;

export const lowStock = <T extends Pick<InventoryItem, 'quantity' | 'min_quantity'>>(items: T[]): T[] =>
  items.filter(isLow);

const comparable = (name: string) => cleanName(name).toLowerCase();

/** Whether something still to be bought already has this name. */
export function isPendingInList(name: string, list: Pick<ShoppingItem, 'ingredient_name' | 'purchased'>[]): boolean {
  return list.some((item) => !item.purchased && comparable(item.ingredient_name) === comparable(name));
}
