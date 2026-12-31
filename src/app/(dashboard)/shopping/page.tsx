'use client';

import { useEffect, useState, useCallback } from 'react';
import { AddButton } from '@/components/AddButton';
import { ConfirmDialog, LoadingScreen } from '@/components/Dialog';
import { ErrorBanner } from '@/components/ErrorBanner';
import { PhotoThumb } from '@/components/PhotoThumb';
import { BoxIcon, CartIcon, CheckIcon, CloseIcon, TrashIcon } from '@/components/Icons';
import { PageFooter, TopBar } from '@/components/Shell';
import { ItemForm } from '@/components/shopping/ItemForm';
import { SelectionList } from '@/components/shopping/SelectionList';
import { StoreForm } from '@/components/shopping/StoreForm';
import { StorePill, StoreTag } from '@/components/shopping/StoreTag';
import { StoresSheet } from '@/components/shopping/StoresSheet';
import {
  cardClass,
  dangerButtonClass,
  fieldClass,
  iconButtonClass,
  pillClass,
  primaryButtonClass,
} from '@/components/ui';
import { formatDateKey } from '@/lib/dates';
import { cleanName, formatQuantity } from '@/lib/format';
import { api, errorMessage } from '@/lib/api';
import { groupByStore, newShoppingRow, toggleSelection } from '@/lib/shopping';
import { sortStores } from '@/lib/stores';
import { useAutoRefresh } from '@/lib/useAutoRefresh';
import { useNewShortcut } from '@/lib/useNewShortcut';
import { usePhotoUpload } from '@/lib/usePhotoUpload';
import { type ShoppingFormData, type ShoppingItem, type Store } from '@/types';

const emptyForm = (ingredient_name = '', store_id: number | null = null): ShoppingFormData => ({
  ingredient_name,
  quantity: 1,
  unit: 'unidades',
  store_id,
  notes: '',
  photo_id: null,
  photo: null,
});

const textButtonClass = 'min-h-11 flex-none rounded-xl px-2.5 text-[15px] font-bold text-primary hover:bg-tint';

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
  // What the save button says while saving.
  const [saving, setSaving] = useState<string | null>(null);
  const photoUpload = usePhotoUpload();
  // Shown inside the item form, which covers the page banner.
  const [formError, setFormError] = useState<string | null>(null);
  const [quickName, setQuickName] = useState('');
  const [quickSaving, setQuickSaving] = useState(false);

  const [stores, setStores] = useState<Store[]>([]);
  const [filter, setFilter] = useState<number | null>(null);
  const [showStores, setShowStores] = useState(false);
  // `store` is null while creating one.
  const [storeForm, setStoreForm] = useState<{ store: Store | null } | null>(null);
  const [storeToDelete, setStoreToDelete] = useState<Store | null>(null);
  // Null outside selection mode.
  const [selection, setSelection] = useState<Set<number> | null>(null);
  const [bulkDeleteConfirm, setBulkDeleteConfirm] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  // The spinner only covers the first load: background refreshes must not blank the page.
  const loadItems = useCallback(async () => {
    try {
      const [list, storeList] = await Promise.all([api.shopping.list(), api.stores.list()]);
      setItems(list);
      setStores(storeList);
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

  const pendingItems = items.filter((item) => !item.purchased);
  const purchasedItems = items.filter((item) => item.purchased);
  const pendingGroups = groupByStore(pendingItems, stores);
  const filterStores = sortStores(stores).filter((store) => pendingItems.some((item) => item.store_id === store.id));
  // A filter whose store has nothing pending any more falls back to "Todas".
  const activeFilter = filterStores.some((store) => store.id === filter) ? filter : null;
  const visibleGroups = pendingGroups.filter((group) => activeFilter === null || group.store?.id === activeFilter);
  const storeOf = (item: ShoppingItem) => stores.find((store) => store.id === item.store_id) ?? null;
  const formStoreId = stores.some((store) => store.id === formData.store_id) ? formData.store_id : null;

  const selecting = selection !== null;
  // Items that others bought or deleted meanwhile drop out of the selection.
  const selectedIds = pendingItems.filter((item) => selection?.has(item.id)).map((item) => item.id);
  const selectedCount = selectedIds.length;
  const selected = new Set(selectedIds);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (saving) return;

    const fields = {
      ingredient_name: formData.ingredient_name,
      quantity: formData.quantity,
      unit: formData.unit,
      // Someone else may have deleted the chosen store while the form was open.
      store_id: formStoreId,
      notes: formData.notes,
    };
    let photoId: string | null;
    setSaving(formData.photo ? 'Subiendo foto…' : 'Guardando…');
    setFormError(null);
    try {
      photoId = await photoUpload.resolve(formData);
      setSaving('Guardando…');
      if (editingItem) {
        // Sent only when changed: an untouched photo may have been replaced by someone else.
        const photo = photoId === editingItem.photo_id ? {} : { photo_id: photoId };
        await api.shopping.update(editingItem.id, { ...fields, ...photo });
      } else {
        await api.shopping.add([{ ...fields, photo_id: photoId, date: formatDateKey(new Date()) }]);
      }
    } catch (saveError) {
      // The form stays open on failure so nothing the user typed is lost.
      setFormError(`No se pudo guardar el item: ${errorMessage(saveError)}`);
      setSaving(null);
      return;
    }

    photoUpload.commit(photoId);
    setSaving(null);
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
      await api.shopping.add([newShoppingRow(name, formatDateKey(new Date()), activeFilter)]);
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
    setFormError(null);
    setFormData({
      ingredient_name: item.ingredient_name,
      quantity: item.quantity,
      unit: item.unit,
      store_id: item.store_id,
      notes: item.notes || '',
      photo_id: item.photo_id,
      photo: null,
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
    if (saving) return;
    photoUpload.discard();
    setFormError(null);
    setEditingItem(null);
    // What was already typed in the quick field moves into the full form.
    setFormData(emptyForm(cleanName(quickName), activeFilter));
    setQuickName('');
    setShowForm(true);
  };

  useNewShortcut(openAddForm);

  const closeForm = () => {
    if (saving) return;
    photoUpload.discard();
    setShowForm(false);
    setEditingItem(null);
  };

  const saveStore = (saved: Store) => {
    setStores((current) => [...current.filter((store) => store.id !== saved.id), saved]);
    // A store created from the item form is the one the user wants for that item.
    if (showForm && !storeForm?.store) setFormData((current) => ({ ...current, store_id: saved.id }));
    setStoreForm(null);
    loadItems();
  };

  const confirmDeleteStore = async () => {
    if (!storeToDelete) return;
    try {
      await api.stores.remove(storeToDelete.id);
    } catch (deleteError) {
      setError(`No se pudo eliminar la tienda: ${errorMessage(deleteError)}`);
    }
    setStoreToDelete(null);
    loadItems();
  };

  const runBulk = async (action: 'purchase' | 'delete') => {
    setBulkBusy(true);
    try {
      await api.shopping.bulk(action, selectedIds);
      setSelection(null);
    } catch (bulkError) {
      // The selection stays so the action can be retried.
      const verb = action === 'delete' ? 'eliminar' : 'actualizar';
      setError(`No se pudo ${verb}: ${errorMessage(bulkError)}`);
    }
    setBulkDeleteConfirm(false);
    await loadItems();
    setBulkBusy(false);
  };

  if (loading) {
    return <LoadingScreen title="Compras" label="Cargando lista..." />;
  }

  const renderRow = (item: ShoppingItem) => {
    const store = item.purchased ? storeOf(item) : null;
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
          {/* The cart mixes stores, so each row there names its own. */}
          <span className="flex w-full min-w-0 items-center gap-1.5">
            {store && (
              <span className="flex min-w-0 max-w-[50%]">
                <StoreTag store={store} />
              </span>
            )}
            <span className="min-w-0 truncate text-sm text-muted">{[amount, item.notes].filter(Boolean).join(' · ')}</span>
          </span>
        </button>
        {item.photo_id && <PhotoThumb id={item.photo_id} name={item.ingredient_name} />}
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

  const renderBlock = (key: string | number, heading: React.ReactNode, rows: ShoppingItem[]) => (
    <div key={key} className={`${cardClass} overflow-hidden`}>
      <div className="flex items-center gap-2 px-3 pb-1.5 pt-2.5">
        <h3 className="flex min-w-0">{heading}</h3>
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
        {selecting ? (
          <TopBar
            title={`${selectedCount} ${selectedCount === 1 ? 'seleccionado' : 'seleccionados'}`}
            leading={
              <button type="button" onClick={() => setSelection(null)} aria-label="Salir de la selección" className={iconButtonClass}>
                <CloseIcon />
              </button>
            }
          />
        ) : (
          <TopBar title="Compras">
            <button type="button" onClick={() => setShowStores(true)} className={textButtonClass}>
              Tiendas
            </button>
            {pendingItems.length > 0 && (
              <button type="button" onClick={() => setSelection(new Set())} className={textButtonClass}>
                Seleccionar
              </button>
            )}
          </TopBar>
        )}
        {error ? (
          <ErrorBanner message={error} onDismiss={() => setError(null)} />
        ) : (
          loadError && <ErrorBanner message={loadError} />
        )}
      </div>

      {selecting ? (
        <div className="order-3 w-full px-4 pb-4 pt-1 lg:max-w-xl lg:px-7">
          {pendingItems.length === 0 ? (
            <p className="py-6 text-center text-[15px] text-muted">No queda nada por comprar.</p>
          ) : (
            <SelectionList
              groups={pendingGroups}
              selected={selected}
              onToggle={(ids) => setSelection(toggleSelection(selected, ids))}
            />
          )}
        </div>
      ) : isEmpty ? (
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
            {filterStores.length > 0 && (
              <div role="group" aria-label="Filtrar por tienda" className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => setFilter(null)}
                  aria-pressed={activeFilter === null}
                  className={pillClass(activeFilter === null)}
                >
                  Todas
                </button>
                {filterStores.map((store) => (
                  <StorePill key={store.id} store={store} selected={activeFilter === store.id} onClick={() => setFilter(store.id)} />
                ))}
              </div>
            )}
            {visibleGroups.map((group) =>
              renderBlock(group.store?.id ?? 'none', <StoreTag store={group.store} />, group.items)
            )}
          </section>

          {purchasedItems.length > 0 && (
            <section className="flex min-w-0 flex-col gap-3">
              {sectionHeading('En el carro', purchasedItems.length)}
              {renderBlock(
                'purchased',
                <span className="rounded-lg bg-muted px-2.5 py-0.5 text-[13px] font-bold text-on-primary">Ya en el carro</span>,
                purchasedItems
              )}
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
      <PageFooter className="order-4 lg:static lg:order-2 lg:mt-0 lg:border-0 lg:px-7 lg:pb-3 lg:pt-3">
        {selecting ? (
          <div className="flex flex-col gap-2.5 lg:flex-row">
            <button type="button" onClick={() => runBulk('purchase')} disabled={selectedCount === 0 || bulkBusy} className={primaryButtonClass}>
              <CheckIcon />
              Marcar {selectedCount} como {selectedCount === 1 ? 'comprado' : 'comprados'}
            </button>
            <button type="button" onClick={() => setBulkDeleteConfirm(true)} disabled={selectedCount === 0 || bulkBusy} className={dangerButtonClass}>
              <TrashIcon />
              Eliminar {selectedCount}
            </button>
          </div>
        ) : (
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
        )}
      </PageFooter>

      {showForm && (
        <ItemForm
          title={editingItem ? 'Editar artículo' : 'Añadir a la lista'}
          submitLabel={editingItem ? 'Guardar cambios' : 'Añadir'}
          data={{ ...formData, store_id: formStoreId }}
          stores={stores}
          saving={saving}
          error={formError}
          onChange={setFormData}
          onPhotoChange={(photo) => setFormData((current) => ({ ...current, ...photo }))}
          onNewStore={() => setStoreForm({ store: null })}
          onSubmit={handleSubmit}
          onClose={closeForm}
        />
      )}

      {showStores && (
        <StoresSheet
          stores={stores}
          onAdd={() => setStoreForm({ store: null })}
          onEdit={(store) => setStoreForm({ store })}
          onDelete={setStoreToDelete}
          onClose={() => setShowStores(false)}
        />
      )}

      {storeForm && (
        <StoreForm store={storeForm.store} stores={stores} onSaved={saveStore} onCancel={() => setStoreForm(null)} />
      )}

      {storeToDelete && (
        <ConfirmDialog
          title="¿Eliminar tienda?"
          confirmLabel="Eliminar"
          danger
          onConfirm={confirmDeleteStore}
          onCancel={() => setStoreToDelete(null)}
        >
          <span className="font-semibold text-ink">{storeToDelete.name}</span> se eliminará. Sus artículos seguirán en la
          lista, sin tienda.
        </ConfirmDialog>
      )}

      {bulkDeleteConfirm && selectedCount > 0 && (
        <ConfirmDialog
          title={selectedCount === 1 ? '¿Eliminar 1 artículo?' : `¿Eliminar ${selectedCount} artículos?`}
          confirmLabel="Eliminar"
          danger
          busy={bulkBusy}
          onConfirm={() => runBulk('delete')}
          onCancel={() => setBulkDeleteConfirm(false)}
        >
          {selectedCount === 1 ? 'Se quitará de la lista.' : 'Se quitarán de la lista.'}
        </ConfirmDialog>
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
