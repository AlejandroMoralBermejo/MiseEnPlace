'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { ConfirmDialog, FormDialog, LoadingScreen } from '@/components/Dialog';
import { ErrorBanner } from '@/components/ErrorBanner';
import { AddButton, FloatingAddButton } from '@/components/AddButton';
import { CartIcon, MinusIcon, PlusIcon, SearchIcon, TrashIcon } from '@/components/Icons';
import { PageFooter, TopBar } from '@/components/Shell';
import {
  cardClass,
  dangerOutlineButtonClass,
  fieldClass,
  iconButtonClass,
  labelClass,
  pillClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatDateKey } from '@/lib/dates';
import { isLow, isPendingInList, lowStock, stepQuantity } from '@/lib/inventory';
import { newShoppingRow } from '@/lib/shopping';
import { UNITS } from '@/lib/units';
import { useAutoRefresh } from '@/lib/useAutoRefresh';
import { type InventoryItem } from '@/types';

const emptyForm = {
  ingredient_name: '',
  quantity: 0,
  unit: 'unidades',
  warnWhenLow: false,
  minQuantity: 1,
};

export default function InventoryPage() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{show: boolean; id: number | null; name: string}>({show: false, id: null, name: ''});
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [formData, setFormData] = useState(emptyForm);
  const [lowOnly, setLowOnly] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  // Ids being sent to the shopping list, so a double tap cannot add one twice.
  const adding = useRef(new Set<number>());

  // Stepper writes go out one at a time, so quick taps reach the server in order.
  const writes = useRef({ queue: Promise.resolve(), pending: 0, version: 0 });

  // The spinner only covers the first load: background refreshes must not blank the page.
  const loadItems = useCallback(async () => {
    const { version } = writes.current;
    try {
      const list = await api.inventory.list();
      // A list read while a stepper was writing would put the old quantity back.
      if (writes.current.pending === 0 && writes.current.version === version) setItems(list);
      setLoadError(null);
    } catch (fetchError) {
      setLoadError(`No se pudo cargar el inventario: ${errorMessage(fetchError)}`);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is only set after the await
    loadItems();
  }, [loadItems]);

  useAutoRefresh(loadItems);

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('filter') !== 'low') return;
    // eslint-disable-next-line react-hooks/set-state-in-effect -- the address is only known in the browser
    setLowOnly(true);
    // Dropped from the address so a reload does not undo a later "Todo".
    window.history.replaceState(null, '', window.location.pathname);
  }, []);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 4000);
    return () => clearTimeout(timer);
  }, [notice]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const fields = {
      ingredient_name: formData.ingredient_name,
      quantity: formData.quantity,
      unit: formData.unit,
      min_quantity: formData.warnWhenLow ? formData.minQuantity : null,
    };
    try {
      if (editingItem) {
        await api.inventory.update(editingItem.id, fields);
      } else {
        await api.inventory.create(fields);
      }
    } catch (saveError) {
      // The form stays open on failure so nothing the user typed is lost.
      setError(`No se pudo guardar el ingrediente: ${errorMessage(saveError)}`);
      return;
    }

    setShowForm(false);
    setEditingItem(null);
    setFormData(emptyForm);
    loadItems();
  };

  const handleEdit = (item: InventoryItem) => {
    setEditingItem(item);
    setFormData({
      ingredient_name: item.ingredient_name,
      quantity: item.quantity,
      unit: item.unit,
      warnWhenLow: item.min_quantity !== null,
      minQuantity: item.min_quantity ?? emptyForm.minQuantity,
    });
    setShowForm(true);
  };

  const confirmDelete = async () => {
    if (deleteConfirm.id) {
      try {
        await api.inventory.remove(deleteConfirm.id);
      } catch (deleteError) {
        setError(`No se pudo eliminar: ${errorMessage(deleteError)}`);
        return;
      }
      setDeleteConfirm({ show: false, id: null, name: '' });
      closeForm();
      loadItems();
    }
  };

  const changeQuantity = (item: InventoryItem, delta: 1 | -1) => {
    const quantity = stepQuantity(item.quantity, delta);
    setItems((prev) => prev.map((row) => (row.id === item.id ? { ...row, quantity } : row)));
    const state = writes.current;
    state.pending += 1;
    state.version += 1;
    state.queue = state.queue.then(async () => {
      try {
        await api.inventory.update(item.id, { ingredient_name: item.ingredient_name, quantity, unit: item.unit });
        state.pending -= 1;
      } catch (saveError) {
        state.pending -= 1;
        setError(`No se pudo guardar el ingrediente: ${errorMessage(saveError)}`);
        await loadItems();
      }
    });
  };

  const addToShoppingList = async (item: InventoryItem) => {
    if (adding.current.has(item.id)) return;
    adding.current.add(item.id);
    const name = item.ingredient_name;
    setNotice(null);
    try {
      // Read now: someone else may have added it a moment ago.
      if (isPendingInList(name, await api.shopping.list(false))) {
        setNotice(`${name} ya estaba en la lista de la compra.`);
      } else {
        await api.shopping.add([{ ...newShoppingRow(name, formatDateKey(new Date())), unit: item.unit }]);
        setNotice(`${name} añadido a la compra.`);
      }
    } catch (addError) {
      setError(`No se pudo añadir a la compra: ${errorMessage(addError)}`);
    }
    adding.current.delete(item.id);
  };

  const openAddForm = () => {
    setEditingItem(null);
    setFormData(emptyForm);
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingItem(null);
  };

  const lowCount = lowStock(items).length;
  // With nothing running low the filter is hidden, so it cannot stay applied.
  const showLowOnly = lowOnly && lowCount > 0;
  const filteredItems = (showLowOnly ? lowStock(items) : items).filter((item) =>
    item.ingredient_name.toLowerCase().includes(searchQuery.toLowerCase())
  );

  if (loading) {
    return <LoadingScreen title="Inventario" label="Cargando inventario..." />;
  }

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar title="Inventario">
        <span className="max-lg:hidden">
          <AddButton label="Añadir ingrediente" onClick={openAddForm} />
        </span>
      </TopBar>

      {error ? (
        <ErrorBanner message={error} onDismiss={() => setError(null)} />
      ) : (
        loadError && <ErrorBanner message={loadError} />
      )}

      <div className="flex flex-col gap-3 px-4 pb-4 pt-1 lg:px-7 lg:pt-4">
        <div className="flex flex-col gap-3 md:flex-row md:flex-wrap md:items-center">
          <label className="flex min-h-[50px] items-center gap-2.5 rounded-full border border-line bg-surface px-3.5 text-muted focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/40 md:w-[420px] md:max-w-full">
            <SearchIcon />
            <input
              id="search"
              type="search"
              aria-label="Buscar ingrediente"
              placeholder="Buscar ingrediente"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-11 min-w-0 flex-1 bg-transparent text-base text-ink outline-none placeholder:text-muted"
            />
          </label>

          {lowCount > 0 && (
            <div role="group" aria-label="Filtrar inventario" className="flex flex-wrap gap-2">
              <button type="button" onClick={() => setLowOnly(false)} aria-pressed={!showLowOnly} className={pillClass(!showLowOnly)}>
                Todo
              </button>
              <button type="button" onClick={() => setLowOnly(true)} aria-pressed={showLowOnly} className={pillClass(showLowOnly)}>
                Se acaba ({lowCount})
              </button>
            </div>
          )}
        </div>

        {!loadError && filteredItems.length === 0 && (
          <div className="py-12 text-center">
            <h2 className="font-display text-2xl font-bold">{searchQuery ? 'No encontrado' : 'Inventario vacío'}</h2>
            <p className="mt-2 text-muted">
              {searchQuery ? 'Prueba con otro nombre' : 'Añade tu primer ingrediente para empezar'}
            </p>
          </div>
        )}

        {filteredItems.length > 0 && (
          <ul className="grid grid-cols-1 gap-2 md:grid-cols-2 xl:grid-cols-3">
            {filteredItems.map((item) => (
              <li key={item.id} className={`${cardClass} flex flex-col justify-center`}>
                <div className="flex min-h-14 items-center gap-1 py-1.5 pl-3.5 pr-1">
                  <button
                    type="button"
                    onClick={() => handleEdit(item)}
                    className="flex min-h-11 min-w-0 flex-1 flex-col justify-center gap-0.5 text-left"
                  >
                    <span className="w-full truncate font-semibold leading-tight">{item.ingredient_name}</span>
                    {item.quantity === 0 ? (
                      <span className="text-[13px] font-bold text-danger">Agotado</span>
                    ) : isLow(item) ? (
                      <span className="text-[13px] font-bold text-accent">Se acaba</span>
                    ) : (
                      <span className="w-full truncate text-sm text-muted">{item.unit}</span>
                    )}
                  </button>
                  <div className="flex flex-none items-center rounded-[14px] border border-line">
                    <button
                      type="button"
                      onClick={() => changeQuantity(item, -1)}
                      disabled={item.quantity === 0}
                      aria-label={`Quitar uno de ${item.ingredient_name}`}
                      className={iconButtonClass}
                    >
                      <MinusIcon />
                    </button>
                    <span className="min-w-7 text-center font-bold">{item.quantity.toLocaleString('es-ES')}</span>
                    <button
                      type="button"
                      onClick={() => changeQuantity(item, 1)}
                      aria-label={`Añadir uno a ${item.ingredient_name}`}
                      className={iconButtonClass}
                    >
                      <PlusIcon size={18} />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDeleteConfirm({ show: true, id: item.id, name: item.ingredient_name })}
                    aria-label={`Eliminar ${item.ingredient_name}`}
                    className={`text-danger ${iconButtonClass}`}
                  >
                    <TrashIcon />
                  </button>
                </div>
                {isLow(item) && (
                  <button
                    type="button"
                    onClick={() => addToShoppingList(item)}
                    aria-label={`Añadir ${item.ingredient_name} a la compra`}
                    className="flex min-h-11 items-center gap-2 rounded-b-2xl border-t border-soft px-3.5 text-sm font-bold text-primary hover:bg-tint"
                  >
                    <CartIcon size={18} />
                    Añadir a la compra
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}
      </div>

      <FloatingAddButton label="Añadir ingrediente" onClick={openAddForm} />

      {/* Always mounted so screen readers announce the text when it changes. */}
      <div role="status" className="pointer-events-none fixed inset-x-4 bottom-24 z-20 flex justify-center lg:bottom-6 lg:left-[248px]">
        {notice && (
          <p className="max-w-sm break-words rounded-2xl border border-primary bg-tint px-4 py-3 text-center text-[15px] font-semibold shadow-lg shadow-ink/20">
            {notice}
          </p>
        )}
      </div>

      {showForm && (
        <FormDialog title={editingItem ? 'Editar ingrediente' : 'Añadir ingrediente'} onClose={closeForm}>
          <form onSubmit={handleSubmit} className="flex flex-1 flex-col">
            <div className="flex flex-col gap-4 px-4 pb-4 pt-1">
            <div>
              <label htmlFor="ingredient_name" className={labelClass}>Ingrediente</label>
              <input
                id="ingredient_name"
                type="text"
                value={formData.ingredient_name}
                onChange={(e) => setFormData({ ...formData, ingredient_name: e.target.value })}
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
                  value={Number.isNaN(formData.quantity) ? '' : formData.quantity}
                  onChange={(e) => setFormData({ ...formData, quantity: parseFloat(e.target.value) })}
                  min="0"
                  step="0.1"
                  required
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="unit" className={labelClass}>Unidad</label>
                <select
                  id="unit"
                  value={formData.unit}
                  onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                  className={fieldClass}
                >
                  {UNITS.map((unit) => (
                    <option key={unit} value={unit}>{unit}</option>
                  ))}
                </select>
              </div>
            </div>

              <div className="flex flex-col gap-2">
                <label className="flex min-h-12 cursor-pointer items-center gap-3">
                  <input
                    type="checkbox"
                    checked={formData.warnWhenLow}
                    onChange={(e) => setFormData({ ...formData, warnWhenLow: e.target.checked })}
                    className="h-6 w-6 flex-none accent-primary"
                  />
                  <span className="min-w-0 flex-1">
                    Avisarme cuando quede{' '}
                    {Number.isNaN(formData.minQuantity) ? 'poco' : `${formData.minQuantity.toLocaleString('es-ES')} o menos`}
                  </span>
                </label>
                {formData.warnWhenLow && (
                  <div>
                    <label htmlFor="min_quantity" className={labelClass}>Cantidad mínima</label>
                    <input
                      id="min_quantity"
                      type="number"
                      value={Number.isNaN(formData.minQuantity) ? '' : formData.minQuantity}
                      onChange={(e) => setFormData({ ...formData, minQuantity: parseFloat(e.target.value) })}
                      min="0"
                      step="any"
                      required
                      className={fieldClass}
                    />
                  </div>
                )}
              </div>

              {editingItem && (
                <button
                  type="button"
                  onClick={() => setDeleteConfirm({ show: true, id: editingItem.id, name: editingItem.ingredient_name })}
                  className={dangerOutlineButtonClass}
                >
                  <TrashIcon />
                  Eliminar ingrediente
                </button>
              )}
            </div>

            <PageFooter className="lg:rounded-b-3xl">
              <button type="submit" className={primaryButtonClass}>
                {editingItem ? 'Guardar cambios' : 'Añadir'}
              </button>
              <button type="button" onClick={closeForm} className={secondaryButtonClass}>
                Cancelar
              </button>
            </PageFooter>
          </form>
        </FormDialog>
      )}

      {deleteConfirm.show && (
        <ConfirmDialog
          title="¿Eliminar ingrediente?"
          confirmLabel="Eliminar"
          danger
          onConfirm={confirmDelete}
          onCancel={() => setDeleteConfirm({ show: false, id: null, name: '' })}
        >
          <span className="font-semibold text-ink">{deleteConfirm.name}</span> se eliminará del inventario.
        </ConfirmDialog>
      )}
    </div>
  );
}
