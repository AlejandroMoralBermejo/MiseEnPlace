'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import { ConfirmDialog, FormDialog, LoadingScreen } from '@/components/Dialog';
import { ErrorBanner } from '@/components/ErrorBanner';
import { AddButton, FloatingAddButton } from '@/components/AddButton';
import { MinusIcon, PlusIcon, SearchIcon, TrashIcon } from '@/components/Icons';
import { PageFooter, TopBar } from '@/components/Shell';
import {
  cardClass,
  dangerOutlineButtonClass,
  fieldClass,
  iconButtonClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { stepQuantity } from '@/lib/inventory';
import { UNITS } from '@/lib/units';
import { useAutoRefresh } from '@/lib/useAutoRefresh';
import { type InventoryItem } from '@/types';

export default function InventoryPage() {
  const [items, setItems] = useState<InventoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState<InventoryItem | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{show: boolean; id: number | null; name: string}>({show: false, id: null, name: ''});
  const [searchQuery, setSearchQuery] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [formData, setFormData] = useState({
    ingredient_name: '',
    quantity: 0,
    unit: 'unidades',
  });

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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();

    const fields = {
      ingredient_name: formData.ingredient_name,
      quantity: formData.quantity,
      unit: formData.unit,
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
    setFormData({ ingredient_name: '', quantity: 0, unit: 'unidades' });
    loadItems();
  };

  const handleEdit = (item: InventoryItem) => {
    setEditingItem(item);
    setFormData({
      ingredient_name: item.ingredient_name,
      quantity: item.quantity,
      unit: item.unit,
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

  const openAddForm = () => {
    setEditingItem(null);
    setFormData({ ingredient_name: '', quantity: 0, unit: 'unidades' });
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingItem(null);
  };

  const filteredItems = items.filter((item) =>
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
        <label className="flex min-h-[50px] items-center gap-2.5 rounded-full border border-line bg-surface px-3.5 text-muted focus-within:border-primary focus-within:ring-2 focus-within:ring-primary/40 lg:max-w-[420px]">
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

        {!loadError && filteredItems.length === 0 && (
          <div className="py-12 text-center">
            <h2 className="font-display text-2xl font-bold">{searchQuery ? 'No encontrado' : 'Inventario vacío'}</h2>
            <p className="mt-2 text-muted">
              {searchQuery ? 'Prueba con otro nombre' : 'Añade tu primer ingrediente para empezar'}
            </p>
          </div>
        )}

        {filteredItems.length > 0 && (
          <ul className="grid grid-cols-1 gap-2 lg:grid-cols-2 xl:grid-cols-3">
            {filteredItems.map((item) => (
              <li key={item.id} className={`${cardClass} flex min-h-14 items-center gap-1 py-1.5 pl-3.5 pr-1`}>
                <button
                  type="button"
                  onClick={() => handleEdit(item)}
                  className="flex min-h-11 min-w-0 flex-1 flex-col justify-center gap-0.5 text-left"
                >
                  <span className="w-full truncate font-semibold leading-tight">{item.ingredient_name}</span>
                  {item.quantity === 0 ? (
                    <span className="text-[13px] font-bold text-danger">Agotado</span>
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
              </li>
            ))}
          </ul>
        )}
      </div>

      <FloatingAddButton label="Añadir ingrediente" onClick={openAddForm} />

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
