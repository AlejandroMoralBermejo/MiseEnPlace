import { NO_STORE_LABEL } from '@/lib/shopping';
import { type Store } from '@/types';

/** The store's name on its colour, wherever a store is named. */
export function StoreTag({ store }: { store: Store | null }) {
  return (
    <span
      className={`min-w-0 max-w-full truncate rounded-lg px-2.5 py-0.5 text-[13px] font-bold text-on-primary ${store ? '' : 'bg-muted'}`}
      style={store ? { backgroundColor: store.color } : undefined}
    >
      {store?.name ?? NO_STORE_LABEL}
    </span>
  );
}

/** Toggle pill for one store: outlined in its colour, filled with it when selected. */
export function StorePill({ store, selected, onClick }: { store: Store; selected: boolean; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={`flex min-h-11 min-w-0 max-w-full items-center gap-2 rounded-full border px-3 text-[15px] font-semibold ${
        selected ? 'text-on-primary' : 'bg-surface text-ink'
      }`}
      style={{ borderColor: store.color, backgroundColor: selected ? store.color : undefined }}
    >
      <span
        aria-hidden="true"
        className="h-2.5 w-2.5 flex-none rounded-full"
        style={{ backgroundColor: selected ? '#ffffff' : store.color }}
      />
      <span className="truncate">{store.name}</span>
    </button>
  );
}
