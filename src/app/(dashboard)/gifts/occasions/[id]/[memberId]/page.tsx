'use client';

import { useParams } from 'next/navigation';
import { useCallback, useState } from 'react';
import { LoadingScreen } from '@/components/Dialog';
import { ErrorBanner } from '@/components/ErrorBanner';
import { BackLink, SecrecyNote, useLoad, WishDetails } from '@/components/gifts/shared';
import { CheckIcon } from '@/components/Icons';
import { TopBar } from '@/components/Shell';
import { cardClass } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import type { PickableWish } from '@/types';

const actionClass = 'flex min-h-11 flex-none items-center gap-1.5 rounded-full px-4 text-[15px] font-bold disabled:opacity-50';

export default function PickPage() {
  const { id, memberId } = useParams<{ id: string; memberId: string }>();
  const [busy, setBusy] = useState(false);
  const [pickError, setPickError] = useState<string | null>(null);
  const load = useCallback(async () => {
    const [list, members] = await Promise.all([api.gifts.occasionWishes(id, memberId), api.members.list()]);
    return { list, name: members.find((m) => m.id === memberId)?.full_name ?? '' };
  }, [id, memberId]);
  const { data, loading, error, reload } = useLoad(load, 'la lista');

  if (loading) return <LoadingScreen title="Regalos" label="Cargando la lista..." />;

  const toggle = async (wish: PickableWish) => {
    setBusy(true);
    setPickError(null);
    try {
      if (wish.mine) await api.gifts.unpick(wish.id);
      else await api.gifts.pick(id, wish.id);
    } catch (toggleError) {
      setPickError(errorMessage(toggleError));
    }
    await reload();
    setBusy(false);
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar
        title={data ? `Deseos de ${data.name}` : 'Regalos'}
        leading={<BackLink href={`/gifts/occasions/${id}`} />}
      />
      {error && <ErrorBanner message={error} />}
      {pickError && <ErrorBanner message={pickError} onDismiss={() => setPickError(null)} />}

      {data && (
        <div className="flex w-full flex-col gap-3 px-4 pb-4 pt-1 lg:px-7 lg:pt-4">
          <p className="break-words text-[15px] text-muted">{data.list.occasion.name}</p>
          <SecrecyNote>
            {data.name} no ve nada de esto. Los demás ven que algo está elegido, pero no por quién.
          </SecrecyNote>

          <div className="flex flex-col gap-3 md:grid md:grid-cols-2 md:items-start lg:gap-5">
            <div className="flex min-w-0 flex-col gap-3">
              <h2 className="font-display text-[19px] font-bold">Deseados</h2>
              {data.list.wanted.length === 0 && <p className="text-[15px] text-muted">Aún no tiene deseos.</p>}
              {data.list.wanted.map((wish) => (
                <div key={wish.id} className={cardClass}>
                  <WishDetails wish={wish} />
                  <div className="flex justify-end px-3 pb-3">
                    {wish.mine ? (
                      <button
                        type="button"
                        onClick={() => toggle(wish)}
                        disabled={busy}
                        aria-label={`Lo regalas tú: ${wish.name}. Deshacer`}
                        className={`${actionClass} bg-success text-on-primary`}
                      >
                        <CheckIcon />
                        Lo regalas tú
                      </button>
                    ) : wish.taken ? (
                      <span className="flex min-h-11 items-center rounded-full bg-soft px-4 text-[15px] font-semibold text-muted">
                        Ya elegido
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={() => toggle(wish)}
                        disabled={busy}
                        aria-label={`Elegir ${wish.name}`}
                        className={`${actionClass} bg-primary text-on-primary`}
                      >
                        Elegir
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>

            <div className="flex min-w-0 flex-col gap-3">
              <h2 className="font-display text-[19px] font-bold">Mejor evitar</h2>
              {data.list.avoid.length === 0 ? (
                <p className="text-[15px] text-muted">No ha apuntado nada.</p>
              ) : (
                <ul className={`${cardClass} divide-y divide-soft overflow-hidden`}>
                  {data.list.avoid.map((wish) => (
                    <li key={wish.id}>
                      <WishDetails wish={wish} />
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
