import { AddButton } from '@/components/AddButton';
import { Sheet } from '@/components/Dialog';
import { PencilIcon, TrashIcon } from '@/components/Icons';
import { iconButtonClass, secondaryButtonClass } from '@/components/ui';
import { sortStores } from '@/lib/stores';
import { type Store } from '@/types';
import { StoreTag } from './StoreTag';

export function StoresSheet({
  stores,
  onAdd,
  onEdit,
  onDelete,
  onClose,
}: {
  stores: Store[];
  onAdd: () => void;
  onEdit: (store: Store) => void;
  onDelete: (store: Store) => void;
  onClose: () => void;
}) {
  return (
    <Sheet title="Tiendas">
      {stores.length === 0 ? (
        <p className="text-[15px] text-muted">Todavía no tienes ninguna tienda.</p>
      ) : (
        <ul>
          {sortStores(stores).map((store) => (
            <li key={store.id} className="flex min-h-12 items-center gap-1 border-b border-soft py-1">
              <span className="flex min-w-0 flex-1">
                <StoreTag store={store} />
              </span>
              <button type="button" onClick={() => onEdit(store)} aria-label={`Editar tienda ${store.name}`} className={iconButtonClass}>
                <PencilIcon />
              </button>
              <button
                type="button"
                onClick={() => onDelete(store)}
                aria-label={`Eliminar tienda ${store.name}`}
                className={`text-danger ${iconButtonClass}`}
              >
                <TrashIcon />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="flex justify-end">
        <AddButton label="Nueva tienda" onClick={onAdd} />
      </div>
      <button type="button" onClick={onClose} className={secondaryButtonClass}>
        Cerrar
      </button>
    </Sheet>
  );
}
