import { type Store } from '@/types';

/** Every colour keeps white text readable. The server accepts no other value. */
export const STORE_COLORS = [
  { value: '#C2470A', name: 'Naranja' },
  { value: '#7A3FC4', name: 'Morado' },
  { value: '#17703F', name: 'Verde' },
  { value: '#0E7490', name: 'Turquesa' },
  { value: '#B0257A', name: 'Rosa' },
  { value: '#8A6A00', name: 'Mostaza' },
  { value: '#C8102E', name: 'Rojo' },
  { value: '#0B4FD6', name: 'Azul' },
  { value: '#1B2A5C', name: 'Azul marino' },
  { value: '#6D4128', name: 'Marrón' },
  { value: '#56606E', name: 'Gris' },
  { value: '#1F1F1F', name: 'Negro' },
] as const;

export type StoreColor = (typeof STORE_COLORS)[number]['value'];

export const STORE_COLOR_VALUES = STORE_COLORS.map((color) => color.value) as [StoreColor, ...StoreColor[]];

export const isStoreColor = (value: string): value is StoreColor =>
  (STORE_COLOR_VALUES as string[]).includes(value);

/** The colour proposed for a new store: the first one nobody uses, then in rotation. */
export function nextStoreColor(stores: Pick<Store, 'color'>[]): StoreColor {
  const used = new Set<string>(stores.map((store) => store.color));
  return (
    STORE_COLOR_VALUES.find((color) => !used.has(color)) ?? STORE_COLOR_VALUES[stores.length % STORE_COLOR_VALUES.length]
  );
}

export const sortStores = (stores: Store[]): Store[] => [...stores].sort((a, b) => a.name.localeCompare(b.name, 'es'));
