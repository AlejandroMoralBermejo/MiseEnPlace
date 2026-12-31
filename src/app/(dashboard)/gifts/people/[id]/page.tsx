'use client';

import { useParams } from 'next/navigation';
import { useCallback } from 'react';
import { LoadingScreen } from '@/components/Dialog';
import { ErrorBanner } from '@/components/ErrorBanner';
import { BackLink, useLoad, WishDetails } from '@/components/gifts/shared';
import { TopBar } from '@/components/Shell';
import { cardClass } from '@/components/ui';
import { api } from '@/lib/api';
import type { Wish } from '@/types';

function Section({ title, wishes, empty }: { title: string; wishes: Wish[]; empty: string }) {
  return (
    <>
      <h2 className="font-display text-[19px] font-bold">{title}</h2>
      {wishes.length === 0 ? (
        <p className="text-[15px] text-muted">{empty}</p>
      ) : (
        <ul className={`${cardClass} divide-y divide-soft overflow-hidden`}>
          {wishes.map((wish) => (
            <li key={wish.id}>
              <WishDetails wish={wish} />
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

export default function MemberWishesPage() {
  const { id } = useParams<{ id: string }>();
  const load = useCallback(async () => {
    const [list, members] = await Promise.all([api.gifts.memberWishes(id), api.members.list()]);
    return { list, name: members.find((m) => m.id === id)?.full_name ?? '' };
  }, [id]);
  const { data, loading, error } = useLoad(load, 'la lista');

  if (loading) return <LoadingScreen title="Regalos" label="Cargando la lista..." />;

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar title={data ? `Deseos de ${data.name}` : 'Regalos'} leading={<BackLink href="/gifts" />} />
      {error && <ErrorBanner message={error} />}
      {data && (
        <div className="flex w-full flex-col gap-3 px-4 pb-4 pt-1 lg:max-w-xl lg:px-7 lg:pt-4">
          <p className="text-[15px] text-muted">Para elegir un regalo, entra en una ocasión.</p>
          <Section title="Deseados" wishes={data.list.wanted} empty="Aún no tiene deseos." />
          <Section title="Mejor evitar" wishes={data.list.avoid} empty="No ha apuntado nada." />
        </div>
      )}
    </div>
  );
}
