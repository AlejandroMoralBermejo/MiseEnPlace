'use client';

import { useEffect, useRef, useState } from 'react';
import { ConfirmDialog, FormDialog } from '@/components/Dialog';
import { PhotoField } from '@/components/PhotoField';
import { PageFooter } from '@/components/Shell';
import {
  dangerOutlineButtonClass,
  fieldClass,
  labelClass,
  primaryButtonClass,
  secondaryButtonClass,
  textareaClass,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { fillFromPreview, MAX_WISH_NAME, parsePrice, webUrl, type WishKind } from '@/lib/gifts';
import { previewLink } from '@/lib/link-preview';
import { usePhotoUpload } from '@/lib/usePhotoUpload';
import type { PhotoDraft, Wish } from '@/types';

const FILLED_LABELS = ['nombre', 'precio', 'foto'];

export function WishForm({
  wish,
  kind,
  onSaved,
  onClose,
}: {
  /** The wish being edited; none to add one. */
  wish?: Wish;
  kind: WishKind;
  onSaved: () => void;
  onClose: () => void;
}) {
  const [fields, setFields] = useState(() => ({
    url: wish?.url ?? '',
    name: wish?.name ?? '',
    price: wish?.price != null ? String(wish.price).replace('.', ',') : '',
    description: wish?.description ?? '',
    photo: { photo: null, photo_id: wish?.photo_id ?? null } as PhotoDraft,
  }));
  // Read by the preview when it arrives, so it cannot overwrite what was typed meanwhile.
  const latest = useRef(fields);
  const update = (patch: Partial<typeof fields>) => {
    latest.current = { ...latest.current, ...patch };
    setFields(latest.current);
  };

  const [preparingPhoto, setPreparingPhoto] = useState(false);
  const [reading, setReading] = useState(false);
  const [linkNote, setLinkNote] = useState<string | null>(null);
  const [linkError, setLinkError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const upload = usePhotoUpload();

  // Photos the previews stored on the server and nothing uses yet.
  const previews = useRef(new Set<string>());
  const closed = useRef(false);
  const discardPreviews = (keep: string | null) => {
    for (const id of previews.current) if (id !== keep) api.uploads.discard(id).catch(() => {});
    previews.current.clear();
  };
  useEffect(() => {
    closed.current = false;
    return () => {
      closed.current = true;
    };
  }, []);

  const close = () => {
    upload.discard();
    discardPreviews(null);
    onClose();
  };

  const readLink = async () => {
    const url = webUrl(fields.url);
    if (!url) return;
    setReading(true);
    setLinkNote(null);
    setLinkError(null);
    try {
      const preview = await previewLink(url);
      if (closed.current) {
        if (preview.photo_id) api.uploads.discard(preview.photo_id).catch(() => {});
        return;
      }
      if (preview.photo_id) previews.current.add(preview.photo_id);
      const now = latest.current;
      const fill = fillFromPreview(
        { name: now.name, price: now.price, hasPhoto: !!(now.photo.photo || now.photo.photo_id) },
        preview
      );
      update({
        ...(fill.name !== undefined && { name: fill.name }),
        ...(fill.price !== undefined && { price: fill.price }),
        ...(fill.photo_id !== undefined && { photo: { photo: null, photo_id: fill.photo_id } }),
      });
      const filled = [fill.name, fill.price, fill.photo_id].flatMap((value, i) =>
        value === undefined ? [] : [FILLED_LABELS[i]]
      );
      setLinkNote(
        filled.length
          ? `Rellenado desde el enlace: ${filled.join(', ')}. Revísalo.`
          : 'El enlace no aporta nada nuevo. No se ha cambiado lo que ya habías escrito.'
      );
    } catch (previewError) {
      setLinkError(errorMessage(previewError));
    }
    setReading(false);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    const price = parsePrice(fields.price);
    if (price === undefined) return setError('El precio debe ser un número, por ejemplo 25 o 12,50');
    const url = fields.url.trim() ? webUrl(fields.url) : null;
    if (fields.url.trim() && !url) return setError('El enlace debe empezar por http:// o https://');
    if (!fields.name.trim()) return setError('Escribe un nombre');
    setSaving(true);
    setError(null);
    try {
      const photo_id = await upload.resolve(fields.photo);
      const data = { name: fields.name.trim(), description: fields.description.trim(), price, url, photo_id };
      if (wish) await api.gifts.updateWish(wish.id, data);
      else await api.gifts.createWish({ kind, ...data });
      upload.commit(photo_id);
      discardPreviews(photo_id);
      onSaved();
    } catch (saveError) {
      setError(errorMessage(saveError));
      setSaving(false);
    }
  };

  const remove = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.gifts.removeWish(wish!.id);
      upload.discard();
      discardPreviews(null);
      onSaved();
    } catch (removeError) {
      setError(errorMessage(removeError));
      setSaving(false);
    }
  };

  const title =
    kind === 'wanted' ? (wish ? 'Editar deseo' : 'Nuevo deseo') : wish ? 'Editar cosa a evitar' : 'Nueva cosa a evitar';

  return (
    <FormDialog title={title} onClose={close}>
      <form onSubmit={submit} noValidate className="flex flex-1 flex-col">
        <div className="flex flex-col gap-4 px-4 pb-4 pt-1">
          <div>
            <label htmlFor="wish_url" className={labelClass}>
              Enlace de compra (opcional)
            </label>
            <input
              id="wish_url"
              type="url"
              value={fields.url}
              onChange={(e) => update({ url: e.target.value })}
              placeholder="Pega aquí el enlace"
              className={fieldClass}
            />
            {webUrl(fields.url) && (
              <button
                type="button"
                onClick={readLink}
                disabled={reading || saving}
                className={`${secondaryButtonClass} mt-2 w-full`}
              >
                Rellenar desde el enlace
              </button>
            )}
            {reading && (
              <p role="status" className="mt-1.5 text-sm text-muted">
                Leyendo el enlace…
              </p>
            )}
            {linkNote && !reading && (
              <p role="status" className="mt-1.5 text-sm font-medium text-success">
                {linkNote}
              </p>
            )}
            {linkError && !reading && (
              <p role="alert" className="mt-1.5 break-words text-sm font-medium text-danger">
                {linkError}
              </p>
            )}
          </div>

          <PhotoField
            value={fields.photo}
            onChange={(photo) => update({ photo })}
            onBusyChange={setPreparingPhoto}
            disabled={saving}
          />

          <div>
            <label htmlFor="wish_name" className={labelClass}>
              Nombre
            </label>
            <input
              id="wish_name"
              value={fields.name}
              onChange={(e) => update({ name: e.target.value })}
              maxLength={MAX_WISH_NAME}
              required
              className={fieldClass}
            />
          </div>

          <div>
            <label htmlFor="wish_price" className={labelClass}>
              Precio aproximado (opcional, en euros)
            </label>
            <input
              id="wish_price"
              inputMode="decimal"
              value={fields.price}
              onChange={(e) => update({ price: e.target.value })}
              className={fieldClass}
            />
          </div>

          <div>
            <label htmlFor="wish_description" className={labelClass}>
              Descripción (opcional)
            </label>
            <textarea
              id="wish_description"
              value={fields.description}
              onChange={(e) => update({ description: e.target.value })}
              maxLength={5000}
              rows={3}
              placeholder={kind === 'wanted' ? 'Por qué la quieres, color, tamaño…' : 'Por qué prefieres evitarlo'}
              className={textareaClass}
            />
          </div>

          {wish && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setConfirmDelete(true);
              }}
              disabled={saving}
              className={dangerOutlineButtonClass}
            >
              Borrar
            </button>
          )}
        </div>

        <PageFooter className="lg:rounded-b-3xl">
          {error && !confirmDelete && (
            <p role="alert" className="break-words text-sm font-medium text-danger">
              {error}
            </p>
          )}
          <button type="submit" disabled={saving || reading || preparingPhoto} className={primaryButtonClass}>
            {saving ? 'Guardando…' : kind === 'wanted' ? 'Guardar deseo' : 'Guardar'}
          </button>
          <button type="button" onClick={close} disabled={saving} className={secondaryButtonClass}>
            Cancelar
          </button>
        </PageFooter>
      </form>

      {confirmDelete && (
        <ConfirmDialog
          title={`¿Borrar «${wish!.name}»?`}
          confirmLabel="Borrar"
          danger
          busy={saving}
          error={error}
          onConfirm={remove}
          onCancel={() => setConfirmDelete(false)}
        >
          Desaparecerá de tu lista.
        </ConfirmDialog>
      )}
    </FormDialog>
  );
}
