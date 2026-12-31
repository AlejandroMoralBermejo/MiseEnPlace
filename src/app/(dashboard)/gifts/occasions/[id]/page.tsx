'use client';

import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { Avatar } from '@/components/Avatar';
import { ConfirmDialog, LoadingScreen } from '@/components/Dialog';
import { ErrorBanner } from '@/components/ErrorBanner';
import { OccasionForm } from '@/components/gifts/OccasionForm';
import { BackLink, SecrecyNote, useLoad } from '@/components/gifts/shared';
import { ChevronRightIcon, GiftIcon, PencilIcon } from '@/components/Icons';
import { TopBar, useShell } from '@/components/Shell';
import { cardClass, iconButtonClass, primaryButtonClass, secondaryButtonClass } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { formatDateKey } from '@/lib/dates';
import { countTaken, countWishes, MIN_PARTICIPANTS, occasionDate } from '@/lib/gifts';

type Confirm = 'redo' | 'reset';

export default function OccasionPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { user } = useShell();
  const [editing, setEditing] = useState(false);
  const [confirm, setConfirm] = useState<Confirm | null>(null);
  const [busy, setBusy] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);
  const load = useCallback(async () => {
    const [occasion, members] = await Promise.all([api.gifts.occasion(id), api.members.list()]);
    return { occasion, members };
  }, [id]);
  const { data, loading, error, reload } = useLoad(load, 'la ocasión');

  if (loading) return <LoadingScreen title="Regalos" label="Cargando la ocasión..." />;

  const occasion = data?.occasion;
  const members = data?.members ?? [];
  const nameOf = (memberId: string | null) => members.find((m) => m.id === memberId)?.full_name ?? '';

  const run = async (action: () => Promise<unknown>) => {
    setBusy(true);
    setActionError(null);
    try {
      await action();
      setConfirm(null);
      await reload();
    } catch (runError) {
      setActionError(errorMessage(runError));
    }
    setBusy(false);
  };

  const subtitle =
    occasion &&
    [
      occasion.date && occasionDate(occasion.date, formatDateKey(new Date())),
      occasion.kind === 'general'
        ? 'Todos regalan a todos'
        : occasion.kind === 'birthday'
          ? occasion.surprise
            ? 'Para ti'
            : `Para ${nameOf(occasion.honoree_id)}`
          : 'Amigo invisible',
      occasion.kind === 'general' && `${members.length} ${members.length === 1 ? 'persona' : 'personas'}`,
      occasion.kind === 'secret_santa' && `${occasion.participant_ids.length} participan`,
    ]
      .filter(Boolean)
      .join(' · ');

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar title={occasion?.name ?? 'Regalos'} leading={<BackLink href="/gifts" />}>
        {occasion?.can_manage && (
          <button
            type="button"
            onClick={() => setEditing(true)}
            aria-label="Editar ocasión"
            className={`text-primary ${iconButtonClass}`}
          >
            <PencilIcon />
          </button>
        )}
      </TopBar>

      {error && <ErrorBanner message={error} />}
      {actionError && !confirm && <ErrorBanner message={actionError} onDismiss={() => setActionError(null)} />}

      {occasion && (
        <div className="flex w-full flex-col gap-3 px-4 pb-4 pt-1 lg:px-7 lg:pt-4">
          <p className="break-words text-[15px] text-muted">{subtitle}</p>

          {occasion.surprise ? (
            <div className={`${cardClass} flex flex-col items-center gap-3 p-6 text-center md:max-w-xl`}>
              <span className="text-primary">
                <GiftIcon size={48} />
              </span>
              <h2 className="font-display text-2xl font-bold">Es una sorpresa</h2>
              <p className="text-[15px] leading-normal text-muted">
                No puedes ver quién participa ni qué han elegido. Ten tu lista de deseos al día para que acierten.
              </p>
              <Link href="/gifts/mine" className={primaryButtonClass}>
                Revisar mi lista de deseos
              </Link>
            </div>
          ) : (
            <>
              {occasion.kind === 'secret_santa' && (
                <>
                  <p className="break-words text-[15px]">
                    Participan: {occasion.participant_ids.map((p) => (p === user.id ? 'tú' : nameOf(p))).join(', ')}
                  </p>
                  {!occasion.drawn && (
                    <p className="text-[15px] text-muted">
                      {occasion.participant_ids.length < MIN_PARTICIPANTS
                        ? `Hacen falta al menos ${MIN_PARTICIPANTS} personas para el sorteo.`
                        : 'Todavía no se ha hecho el sorteo.'}
                    </p>
                  )}
                  {occasion.drawn && !occasion.recipient_id && (
                    <p className="text-[15px] text-muted">El sorteo está hecho. No participas en él.</p>
                  )}
                </>
              )}

              <div className="flex flex-col gap-3 md:grid md:grid-cols-2">
                {occasion.people.map((person) => (
                  <Link
                    key={person.id}
                    href={`/gifts/occasions/${occasion.id}/${person.id}`}
                    className={`${cardClass} flex min-h-[68px] items-center gap-3 p-3 hover:bg-tint`}
                  >
                    <Avatar name={nameOf(person.id)} />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words font-semibold leading-tight">
                        {occasion.kind === 'secret_santa' ? `Te ha tocado ${nameOf(person.id)}` : nameOf(person.id)}
                      </span>
                      <span className="block text-sm text-muted">
                        {countWishes(person.wishes)}
                        {person.wishes > 0 && ` · ${countTaken(person.taken)}`}
                      </span>
                      {person.my_picks.length > 0 && (
                        <span className="block break-words text-sm font-semibold text-primary">
                          Tú le regalas: {person.my_picks.join(', ')}
                        </span>
                      )}
                    </span>
                    <ChevronRightIcon size={18} />
                  </Link>
                ))}
              </div>

              {occasion.kind === 'secret_santa' && occasion.can_manage && (
                <div className="flex flex-col gap-3 md:flex-row md:[&>button]:px-10">
                  {occasion.drawn ? (
                    <>
                      <button type="button" onClick={() => setConfirm('redo')} disabled={busy} className={secondaryButtonClass}>
                        Repetir el sorteo
                      </button>
                      <button type="button" onClick={() => setConfirm('reset')} disabled={busy} className={secondaryButtonClass}>
                        Anular el sorteo
                      </button>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => run(() => api.gifts.draw(occasion.id))}
                      disabled={busy || occasion.participant_ids.length < MIN_PARTICIPANTS}
                      className={primaryButtonClass}
                    >
                      Hacer el sorteo
                    </button>
                  )}
                </div>
              )}

              <SecrecyNote>De ti no ves nada: ni quién te regala ni qué han elegido de tu lista.</SecrecyNote>
            </>
          )}
        </div>
      )}

      {editing && occasion && (
        <OccasionForm
          occasion={occasion}
          members={members}
          onSaved={() => {
            setEditing(false);
            reload();
          }}
          onDeleted={() => router.push('/gifts')}
          onClose={() => setEditing(false)}
        />
      )}

      {confirm && occasion && (
        <ConfirmDialog
          title={confirm === 'redo' ? '¿Repetir el sorteo?' : '¿Anular el sorteo?'}
          confirmLabel={confirm === 'redo' ? 'Repetir' : 'Anular'}
          danger
          busy={busy}
          error={actionError}
          onConfirm={() =>
            run(() => (confirm === 'redo' ? api.gifts.draw(occasion.id, true) : api.gifts.resetDraw(occasion.id)))
          }
          onCancel={() => {
            setConfirm(null);
            setActionError(null);
          }}
        >
          {confirm === 'redo' ? 'A cada persona le puede tocar otra.' : 'Nadie tendrá a quién regalar hasta que se repita.'}{' '}
          Lo elegido en esta ocasión quedará libre.
        </ConfirmDialog>
      )}
    </div>
  );
}
