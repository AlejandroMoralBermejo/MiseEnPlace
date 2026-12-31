import { useState } from 'react';
import { AddButton } from '@/components/AddButton';
import { FormDialog } from '@/components/Dialog';
import { PhotoField } from '@/components/PhotoField';
import { PageFooter } from '@/components/Shell';
import { fieldClass, labelClass, pillClass, primaryButtonClass, secondaryButtonClass } from '@/components/ui';
import { NO_STORE_LABEL } from '@/lib/shopping';
import { sortStores } from '@/lib/stores';
import { UNITS } from '@/lib/units';
import { type PhotoDraft, type ShoppingFormData, type Store } from '@/types';
import { StorePill } from './StoreTag';

export function ItemForm({
  title,
  submitLabel,
  data,
  stores,
  saving,
  error,
  onChange,
  onPhotoChange,
  onNewStore,
  onSubmit,
  onClose,
}: {
  title: string;
  submitLabel: string;
  data: ShoppingFormData;
  stores: Store[];
  /** Set while saving; says what is going on. */
  saving: string | null;
  /** Why the last save failed. */
  error: string | null;
  onChange: (data: ShoppingFormData) => void;
  /** Separate from `onChange`: it arrives later and must not undo what was typed meanwhile. */
  onPhotoChange: (photo: PhotoDraft) => void;
  onNewStore: () => void;
  onSubmit: (e: React.FormEvent) => void;
  onClose: () => void;
}) {
  const [preparingPhoto, setPreparingPhoto] = useState(false);
  return (
    <FormDialog title={title} onClose={onClose}>
      <form onSubmit={onSubmit} className="flex flex-1 flex-col">
        <div className="flex flex-col gap-4 px-4 pb-4 pt-1">
          <div>
            <label htmlFor="ingredient_name" className={labelClass}>Artículo</label>
            <input
              id="ingredient_name"
              type="text"
              value={data.ingredient_name}
              onChange={(e) => onChange({ ...data, ingredient_name: e.target.value })}
              required
              className={fieldClass}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="quantity" className={labelClass}>Cantidad</label>
              <input
                id="quantity"
                type="number"
                value={Number.isNaN(data.quantity) ? '' : data.quantity}
                onChange={(e) => onChange({ ...data, quantity: parseFloat(e.target.value) })}
                min="0.1"
                step="0.1"
                required
                className={fieldClass}
              />
            </div>
            <div>
              <label htmlFor="unit" className={labelClass}>Unidad</label>
              <select
                id="unit"
                value={data.unit}
                onChange={(e) => onChange({ ...data, unit: e.target.value })}
                className={fieldClass}
              >
                {UNITS.map((unit) => (
                  <option key={unit} value={unit}>{unit}</option>
                ))}
              </select>
            </div>
          </div>

          <div role="group" aria-labelledby="store_label">
            <span id="store_label" className={labelClass}>Tienda</span>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => onChange({ ...data, store_id: null })}
                aria-pressed={data.store_id === null}
                className={pillClass(data.store_id === null)}
              >
                {NO_STORE_LABEL}
              </button>
              {sortStores(stores).map((store) => (
                <StorePill
                  key={store.id}
                  store={store}
                  selected={data.store_id === store.id}
                  onClick={() => onChange({ ...data, store_id: store.id })}
                />
              ))}
              <AddButton compact label="Nueva tienda" onClick={onNewStore} />
            </div>
          </div>

          <PhotoField value={data} onChange={onPhotoChange} onBusyChange={setPreparingPhoto} disabled={!!saving} />

          <div>
            <label htmlFor="notes" className={labelClass}>Notas (opcional)</label>
            <input
              id="notes"
              type="text"
              value={data.notes}
              onChange={(e) => onChange({ ...data, notes: e.target.value })}
              className={fieldClass}
            />
          </div>
        </div>

        <PageFooter className="lg:rounded-b-3xl">
          {error && (
            <p role="alert" className="break-words text-sm font-medium text-danger">
              {error}
            </p>
          )}
          <button type="submit" disabled={!!saving || preparingPhoto} className={primaryButtonClass}>
            {saving ?? submitLabel}
          </button>
          <button type="button" onClick={onClose} disabled={!!saving} className={secondaryButtonClass}>
            Cancelar
          </button>
        </PageFooter>
      </form>
    </FormDialog>
  );
}
