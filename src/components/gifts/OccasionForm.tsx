'use client';

import { useState } from 'react';
import { ConfirmDialog, FormDialog } from '@/components/Dialog';
import { PageFooter, useShell } from '@/components/Shell';
import {
  dangerOutlineButtonClass,
  fieldClass,
  labelClass,
  pillClass,
  primaryButtonClass,
  secondaryButtonClass,
} from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { MIN_PARTICIPANTS, OCCASION_KIND_LABELS, OCCASION_KINDS, type OccasionKind } from '@/lib/gifts';
import type { GiftOccasion, Member } from '@/types';

export function OccasionForm({
  occasion,
  members,
  onSaved,
  onDeleted,
  onClose,
}: {
  /** The occasion being edited; none to add one. */
  occasion?: GiftOccasion;
  members: Member[];
  onSaved: (saved: GiftOccasion) => void;
  onDeleted?: () => void;
  onClose: () => void;
}) {
  const { user } = useShell();
  const [name, setName] = useState(occasion?.name ?? '');
  const [kind, setKind] = useState<OccasionKind>(occasion?.kind ?? 'general');
  const [date, setDate] = useState(occasion?.date ?? '');
  const [honoreeId, setHonoreeId] = useState(occasion?.honoree_id ?? '');
  const [participants, setParticipants] = useState(
    () => new Set(occasion?.kind === 'secret_santa' ? occasion.participant_ids : members.map((m) => m.id))
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const nameOf = (member: Member) => (member.id === user.id ? 'Yo' : member.full_name);
  const honoree = members.find((m) => m.id === honoreeId);

  const toggle = (id: string) => {
    const next = new Set(participants);
    if (!next.delete(id)) next.add(id);
    setParticipants(next);
  };

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!name.trim()) return setError('Escribe un nombre');
    if (!occasion && kind === 'birthday' && !honoreeId) return setError('Elige para quién es');
    if (kind === 'secret_santa' && participants.size < MIN_PARTICIPANTS) {
      return setError(`El amigo invisible necesita al menos ${MIN_PARTICIPANTS} personas`);
    }
    setSaving(true);
    setError(null);
    const shared = {
      name: name.trim(),
      date: date || null,
      ...(kind === 'secret_santa' && { participant_ids: [...participants] }),
    };
    try {
      const saved = occasion
        ? await api.gifts.updateOccasion(occasion.id, shared)
        : await api.gifts.createOccasion({ ...shared, kind, honoree_id: kind === 'birthday' ? honoreeId : null });
      onSaved(saved);
    } catch (saveError) {
      setError(errorMessage(saveError));
      setSaving(false);
    }
  };

  const remove = async () => {
    setSaving(true);
    setError(null);
    try {
      await api.gifts.removeOccasion(occasion!.id);
      onDeleted?.();
    } catch (removeError) {
      setError(errorMessage(removeError));
      setSaving(false);
    }
  };

  return (
    <FormDialog title={occasion ? 'Editar ocasión' : 'Nueva ocasión'} onClose={onClose}>
      <form onSubmit={submit} noValidate className="flex flex-1 flex-col">
        <div className="flex flex-col gap-4 px-4 pb-4 pt-1">
          <div>
            <label htmlFor="occasion_name" className={labelClass}>
              Nombre
            </label>
            <input
              id="occasion_name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              maxLength={200}
              required
              className={fieldClass}
            />
          </div>

          {occasion ? (
            <p className="text-[15px] text-muted">Tipo: {OCCASION_KIND_LABELS[occasion.kind]}</p>
          ) : (
            <div role="group" aria-labelledby="occasion_kind">
              <span id="occasion_kind" className={labelClass}>
                Tipo
              </span>
              <div className="flex flex-wrap gap-2">
                {OCCASION_KINDS.map((option) => (
                  <button
                    key={option}
                    type="button"
                    onClick={() => setKind(option)}
                    aria-pressed={kind === option}
                    className={pillClass(kind === option)}
                  >
                    {OCCASION_KIND_LABELS[option]}
                  </button>
                ))}
              </div>
            </div>
          )}

          {!occasion && kind === 'birthday' && (
            <div role="group" aria-labelledby="occasion_honoree">
              <span id="occasion_honoree" className={labelClass}>
                ¿Para quién?
              </span>
              <div className="flex flex-wrap gap-2">
                {members.map((member) => (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => setHonoreeId(member.id)}
                    aria-pressed={honoreeId === member.id}
                    className={`max-w-full truncate ${pillClass(honoreeId === member.id)}`}
                  >
                    {nameOf(member)}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div>
            <label htmlFor="occasion_date" className={labelClass}>
              Fecha (opcional)
            </label>
            <input
              id="occasion_date"
              type="date"
              value={date}
              onChange={(e) => setDate(e.target.value)}
              className={fieldClass}
            />
          </div>

          {kind === 'secret_santa' && (
            <div role="group" aria-labelledby="occasion_participants">
              <span id="occasion_participants" className={labelClass}>
                Participan
              </span>
              <div className="flex flex-wrap gap-2">
                {members.map((member) => (
                  <button
                    key={member.id}
                    type="button"
                    onClick={() => toggle(member.id)}
                    disabled={occasion?.drawn}
                    aria-pressed={participants.has(member.id)}
                    className={`max-w-full truncate disabled:opacity-60 ${pillClass(participants.has(member.id))}`}
                  >
                    {nameOf(member)}
                  </button>
                ))}
              </div>
              <p className="mt-1.5 text-sm text-muted">
                {occasion?.drawn
                  ? 'Anula el sorteo para cambiar quién participa.'
                  : 'La app hace el sorteo y cada persona ve solo a quién regala.'}
              </p>
            </div>
          )}

          {kind === 'birthday' && honoree && (
            <p className="rounded-xl bg-tint p-3 text-[15px] text-primary">
              {honoree.id === user.id ? 'Tú no verás' : `${honoree.full_name} no verá`} nada de esta ocasión.
            </p>
          )}

          {occasion && onDeleted && (
            <button
              type="button"
              onClick={() => {
                setError(null);
                setConfirmDelete(true);
              }}
              disabled={saving}
              className={dangerOutlineButtonClass}
            >
              Borrar ocasión
            </button>
          )}
        </div>

        <PageFooter className="lg:rounded-b-3xl">
          {error && !confirmDelete && (
            <p role="alert" className="break-words text-sm font-medium text-danger">
              {error}
            </p>
          )}
          <button type="submit" disabled={saving} className={primaryButtonClass}>
            {saving ? 'Guardando…' : occasion ? 'Guardar cambios' : 'Crear ocasión'}
          </button>
          <button type="button" onClick={onClose} disabled={saving} className={secondaryButtonClass}>
            Cancelar
          </button>
        </PageFooter>
      </form>

      {confirmDelete && (
        <ConfirmDialog
          title={`¿Borrar «${occasion!.name}»?`}
          confirmLabel="Borrar"
          danger
          busy={saving}
          error={error}
          onConfirm={remove}
          onCancel={() => setConfirmDelete(false)}
        >
          Lo elegido en esta ocasión quedará libre otra vez.
        </ConfirmDialog>
      )}
    </FormDialog>
  );
}
