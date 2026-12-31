'use client';

import { useEffect, useState, useCallback } from 'react';
import { AddButton } from '@/components/AddButton';
import { ConfirmDialog, FormDialog, LoadingScreen } from '@/components/Dialog';
import { ErrorBanner } from '@/components/ErrorBanner';
import { BoxIcon, CartIcon, TrashIcon } from '@/components/Icons';
import { PageFooter, TopBar } from '@/components/Shell';
import {
  cardClass,
  fieldClass,
  iconButtonClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui';
import { formatDateKey } from '@/lib/dates';
import { cleanName, formatQuantity } from '@/lib/format';
import { api, errorMessage } from '@/lib/api';
import { DEFAULT_STORE, groupByStore, newShoppingRow } from '@/lib/shopping';
import { UNITS } from '@/lib/units';
import { useAutoRefresh } from '@/lib/useAutoRefresh';
import { useNewShortcut } from '@/lib/useNewShortcut';
import { type ShoppingItem } from '@/types';

const emptyForm = (ingredient_name = '') => ({
  ingredient_name,
  quantity: 1,
  unit: 'unidades',
  store: DEFAULT_STORE,
  notes: '',
});

export default function ShoppingPage() {
  const [items, setItems] = useState<ShoppingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [editingItem, setEditingItem] = useState<ShoppingItem | null>(null);
  const [deleteConfirm, setDeleteConfirm] = useState<{show: boolean; id: number | null; name: string}>({show: false, id: null, name: ''});
  const [purchaseModal, setPurchaseModal] = useState(false);
  const [purchaseLoading, setPurchaseLoading] = useState(false);
  const [successModal, setSuccessModal] = useState<{show: boolean; count: number}>({show: false, count: 0});
  const [clearModal, setClearModal] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [formData, setFormData] = useState(emptyForm());
  const [quickName, setQuickName] = useState('');
  const [quickSaving, setQuickSaving] = useState(false);

  // The spinner only covers the first load: background refreshes must not blank the page.
  const loadItems = useCallback(async () => {
    try {
      setItems(await api.shopping.list());
      setLoadError(null);
    } catch (fetchError) {
      setLoadError(`No se pudo cargar la lista: ${errorMessage(fetchError)}`);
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
      store: formData.store,
      notes: formData.notes,
    };
    try {
      if (editingItem) {
        await api.shopping.update(editingItem.id, fields);
      } else {
        await api.shopping.add([{ ...fields, date: formatDateKey(new Date()) }]);
      }
    } catch (saveError) {
      // The form stays open on failure so nothing the user typed is lost.
      setError(`No se pudo guardar el item: ${errorMessage(saveError)}`);
      return;
    }

    setShowForm(false);
    setEditingItem(null);
    setFormData(emptyForm());
    loadItems();
  };

  const handleQuickAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    const name = cleanName(quickName);
    if (!name || quickSaving) return;
    setQuickSaving(true);
    try {
      await api.shopping.add([newShoppingRow(name, formatDateKey(new Date()))]);
      setQuickName('');
      await loadItems();
    } catch (saveError) {
      // The text stays in the field so it can be sent again.
      setError(`No se pudo guardar el item: ${errorMessage(saveError)}`);
    }
    setQuickSaving(false);
  };

  const handleEdit = (item: ShoppingItem) => {
    setEditingItem(item);
    setFormData({
      ingredient_name: item.ingredient_name,
      quantity: item.quantity,
      unit: item.unit,
      store: item.store || DEFAULT_STORE,
      notes: item.notes || '',
    });
    setShowForm(true);
  };

  const confirmDelete = async () => {
    if (deleteConfirm.id) {
      try {
        await api.shopping.remove(deleteConfirm.id);
      } catch (deleteError) {
        setError(`No se pudo eliminar: ${errorMessage(deleteError)}`);
        return;
      }
      setDeleteConfirm({ show: false, id: null, name: '' });
      loadItems();
    }
  };

  const togglePurchased = async (item: ShoppingItem) => {
    try {
      await api.shopping.update(item.id, { purchased: !item.purchased });
    } catch (toggleError) {
      setError(`No se pudo actualizar: ${errorMessage(toggleError)}`);
    }
    loadItems();
  };

  const clearPurchased = async () => {
    try {
      await api.shopping.clearPurchased();
    } catch (clearError) {
      setError(`No se pudieron limpiar los comprados: ${errorMessage(clearError)}`);
    }
    setClearModal(false);
    loadItems();
  };

  const executePurchase = async () => {
    setPurchaseLoading(true);
    try {
      const { count } = await api.shopping.purchase();
      if (count > 0) setSuccessModal({ show: true, count });
    } catch (purchaseError) {
      setError(`No se pudo pasar al inventario: ${errorMessage(purchaseError)}`);
    }
    setPurchaseLoading(false);
    setPurchaseModal(false);
    loadItems();
  };

  const openAddForm = () => {
    setEditingItem(null);
    // What was already typed in the quick field moves into the full form.
    setFormData(emptyForm(cleanName(quickName)));
    setQuickName('');
    setShowForm(true);
  };

  useNewShortcut(openAddForm);

  const closeForm = () => {
    setShowForm(false);
    setEditingItem(null);
  };

  const pendingItems = items.filter((item) => !item.purchased);
  const purchasedItems = items.filter((item) => item.purchased);

  if (loading) {
    return <LoadingScreen title="Compras" label="Cargando lista..." />;
  }

  const renderRow = (item: ShoppingItem) => {
    const amount = formatQuantity(item.quantity, item.unit);
    return (
      <li key={item.id} className="flex min-h-12 items-center gap-1 border-t border-soft py-1 pl-1 pr-1">
        <label className="flex h-11 w-11 flex-none cursor-pointer items-center justify-center">
          <input
            type="checkbox"
            checked={item.purchased}
            onChange={() => togglePurchased(item)}
            aria-label={`Marcar ${item.ingredient_name} como ${item.purchased ? 'pendiente' : 'comprado'}`}
            className="h-6 w-6 accent-primary"
          />
        </label>
        <button
          type="button"
          onClick={() => handleEdit(item)}
          className="flex min-h-11 min-w-0 flex-1 flex-col justify-center gap-0.5 text-left"
        >
          <span className={`w-full truncate font-semibold leading-tight ${item.purchased ? 'text-muted line-through' : ''}`}>
            {item.ingredient_name}
          </span>
          <span className="w-full truncate text-sm text-muted">{[amount, item.notes].filter(Boolean).join(' · ')}</span>
        </button>
        <button
          type="button"
          onClick={() => setDeleteConfirm({ show: true, id: item.id, name: item.ingredient_name })}
          aria-label={`Eliminar ${item.ingredient_name}`}
          className={`text-danger ${iconButtonClass}`}
        >
          <TrashIcon />
        </button>
      </li>
    );
  };

  const renderBlock = (label: string, rows: ShoppingItem[]) => (
    <div key={label} className={`${cardClass} overflow-hidden`}>
      <div className="flex items-center gap-2 px-3 pb-1.5 pt-2.5">
        <h3 className="min-w-0 truncate rounded-lg bg-muted px-2.5 py-0.5 text-[13px] font-bold text-on-primary">{label}</h3>
        <span className="ml-auto text-sm text-muted">{rows.length}</span>
      </div>
      <ul>{rows.map(renderRow)}</ul>
    </div>
  );

  const sectionHeading = (title: string, count: number) => (
    <div className="hidden items-baseline justify-between gap-2 lg:flex">
      <h2 className="font-display text-[19px] font-bold">{title}</h2>
      <p className="text-sm text-muted">
        {count} {count === 1 ? 'artículo' : 'artículos'}
      </p>
    </div>
  );

  const isEmpty = items.length === 0 && !loadError;

  return (
    <div className="flex min-h-dvh flex-col">
      <div className="order-1">
        <TopBar title="Compras" />
        {error ? (
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
        ) : (
          loadError && <ErrorBanner message={loadError} />
        )}
      </div>

      {isEmpty ? (
        <div className="order-2 flex flex-1 flex-col items-center justify-center gap-3 px-6 py-12 text-center lg:order-3">
          <span className="flex h-[88px] w-[88px] items-center justify-center rounded-full bg-tint text-primary">
            <CartIcon size={40} />
          </span>
          <h2 className="font-display text-2xl font-bold">Nada por comprar</h2>
          <p className="max-w-sm text-[15px] text-muted">
            Apunta algo abajo o añade los ingredientes de una comida desde el calendario.
          </p>
        </div>
      ) : (
        <div className="order-2 grid grid-cols-1 items-start gap-3 px-4 pb-4 pt-1 lg:order-3 lg:grid-cols-2 lg:gap-5 lg:px-7">
          <section className="flex min-w-0 flex-col gap-3">
            {sectionHeading('Por comprar', pendingItems.length)}
            {groupByStore(pendingItems).map((group) => renderBlock(group.store, group.items))}
          </section>

          {purchasedItems.length > 0 && (
            <section className="flex min-w-0 flex-col gap-3">
              {sectionHeading('En el carro', purchasedItems.length)}
              {renderBlock('Ya en el carro', purchasedItems)}
              <button type="button" onClick={() => setPurchaseModal(true)} className={`${primaryButtonClass} bg-tint! text-primary! lg:bg-primary! lg:text-on-primary!`}>
                <BoxIcon size={20} />
                Pasar {purchasedItems.length} al inventario
              </button>
              <button type="button" onClick={() => setClearModal(true)} className="min-h-11 px-3 text-[15px] font-semibold">
                Limpiar comprados
              </button>
            </section>
          )}
        </div>
      )}

      {/* Below the list on a phone, under the title on desktop. */}
      <PageFooter className="order-3 lg:static lg:order-2 lg:mt-0 lg:border-0 lg:px-7 lg:pb-3 lg:pt-3">
        <form onSubmit={handleQuickAdd} className="flex gap-2 lg:w-[360px]">
          <input
            type="text"
            aria-label="Apuntar artículo"
            placeholder="Apuntar algo…"
            enterKeyHint="done"
            maxLength={200}
            value={quickName}
            onChange={(e) => setQuickName(e.target.value)}
            className={`${fieldClass} rounded-full!`}
          />
          <AddButton label="Añadir con más detalles" onClick={openAddForm} />
        </form>
      </PageFooter>

      {showForm && (
        <FormDialog title={editingItem ? 'Editar artículo' : 'Añadir a la lista'} onClose={closeForm}>
          <form onSubmit={handleSubmit} className="flex flex-1 flex-col">
            <div className="flex flex-col gap-4 px-4 pb-4 pt-1">
            <div>
              <label htmlFor="ingredient_name" className={labelClass}>Artículo</label>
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

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="store" className={labelClass}>Tienda</label>
                <input
                  id="store"
                  type="text"
                  value={formData.store}
                  onChange={(e) => setFormData({ ...formData, store: e.target.value })}
                  className={fieldClass}
                />
              </div>
              <div>
                <label htmlFor="notes" className={labelClass}>Notas (opcional)</label>
                <input
                  id="notes"
                  type="text"
                  value={formData.notes}
                  onChange={(e) => setFormData({ ...formData, notes: e.target.value })}
                  className={fieldClass}
                />
              </div>
            </div>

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

      {purchaseModal && (
        <ConfirmDialog
          sheet
          title="¿Pasar al inventario?"
          confirmLabel="Confirmar"
          busy={purchaseLoading}
          onConfirm={executePurchase}
          onCancel={() => setPurchaseModal(false)}
        >
          <ul className="max-h-56 overflow-y-auto">
            {purchasedItems.map((item) => (
              <li key={item.id} className="flex justify-between gap-3 border-b border-soft py-2">
                <span className="min-w-0 truncate font-medium text-ink">{item.ingredient_name}</span>
                <span className="flex-none text-sm">{formatQuantity(item.quantity, item.unit)}</span>
              </li>
            ))}
          </ul>
        </ConfirmDialog>
      )}

      {successModal.show && (
        <ConfirmDialog
          title="Compra confirmada"
          confirmLabel="Aceptar"
          cancelLabel={null}
          onConfirm={() => setSuccessModal({ show: false, count: 0 })}
        >
          {successModal.count === 1
            ? '1 artículo se ha añadido al inventario.'
            : `${successModal.count} artículos se han añadido al inventario.`}
        </ConfirmDialog>
      )}

      {clearModal && (
        <ConfirmDialog
          title="¿Limpiar comprados?"
          confirmLabel="Limpiar"
          danger
          onConfirm={clearPurchased}
          onCancel={() => setClearModal(false)}
        >
          {purchasedItems.length === 1 ? 'Se eliminará 1 artículo' : `Se eliminarán ${purchasedItems.length} artículos`}{' '}
          de la lista sin añadirlos al inventario.
        </ConfirmDialog>
      )}

      {deleteConfirm.show && (
        <ConfirmDialog
          title="¿Eliminar artículo?"
          confirmLabel="Eliminar"
          danger
          onConfirm={confirmDelete}
          onCancel={() => setDeleteConfirm({ show: false, id: null, name: '' })}
        >
          <span className="font-semibold text-ink">{deleteConfirm.name}</span> se eliminará de la lista.
        </ConfirmDialog>
      )}
    </div>
  );
}
