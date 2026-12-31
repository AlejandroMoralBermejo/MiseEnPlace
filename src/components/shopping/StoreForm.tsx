'use client';

import { useState } from 'react';
import { Sheet } from '@/components/Dialog';
import { fieldClass, labelClass, primaryButtonClass, secondaryButtonClass } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { cleanName } from '@/lib/format';
import { nextStoreColor, STORE_COLORS } from '@/lib/stores';
import { type Store } from '@/types';

/** Creates a store, or renames and recolours `store`. Must not be rendered inside another form. */
export function StoreForm({
  store,
  stores,
  onSaved,
  onCancel,
}: {
  store: Store | null;
  stores: Store[];
  onSaved: (saved: Store) => void;
  onCancel: () => void;
}) {
  const [name, setName] = useState(store?.name ?? '');
  const [color, setColor] = useState<string>(() => store?.color ?? nextStoreColor(stores));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const fields = { name: cleanName(name), color };
    if (!fields.name || saving) return;
    setSaving(true);
    try {
      onSaved(store ? await api.stores.update(store.id, fields) : await api.stores.create(fields));
    } catch (saveError) {
      setError(`No se pudo guardar la tienda: ${errorMessage(saveError)}`);
      setSaving(false);
    }
  };

  return (
    <Sheet title={store ? 'Editar tienda' : 'Nueva tienda'}>
      <p className="text-[15px] leading-normal text-muted">
        El color acompaña a la tienda en toda la lista para no confundirlas.
      </p>
      <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
        <div>
          <label htmlFor="store_name" className={labelClass}>Nombre</label>
          <input
            id="store_name"
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            required
            maxLength={200}
            autoFocus
            className={fieldClass}
          />
        </div>
        <fieldset>
          <legend className={labelClass}>Color</legend>
          <div className="grid grid-cols-6 justify-items-center gap-y-2">
            {STORE_COLORS.map((option) => (
              <input
                key={option.value}
                type="radio"
                name="store_color"
                value={option.value}
                checked={color === option.value}
                onChange={() => setColor(option.value)}
                aria-label={option.name}
                className="h-11 w-11 flex-none cursor-pointer appearance-none rounded-full border-[3px] border-surface checked:ring-2 checked:ring-ink focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
                style={{ backgroundColor: option.value }}
              />
            ))}
          </div>
        </fieldset>
        {error && (
          <p role="alert" className="break-words text-sm font-medium text-danger">
            {error}
          </p>
        )}
        <button type="submit" disabled={saving} className={primaryButtonClass}>
          {saving ? 'Guardando...' : 'Guardar tienda'}
        </button>
        <button type="button" onClick={onCancel} disabled={saving} className={secondaryButtonClass}>
          Cancelar
        </button>
      </form>
    </Sheet>
  );
}
