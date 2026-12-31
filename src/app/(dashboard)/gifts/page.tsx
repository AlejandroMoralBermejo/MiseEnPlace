'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useState } from 'react';
import { AddButton, FloatingAddButton } from '@/components/AddButton';
import { Avatar } from '@/components/Avatar';
import { LoadingScreen } from '@/components/Dialog';
import { ErrorBanner } from '@/components/ErrorBanner';
import { OccasionForm } from '@/components/gifts/OccasionForm';
import { useLoad } from '@/components/gifts/shared';
import { ChevronRightIcon, GiftIcon } from '@/components/Icons';
import { TopBar, useShell } from '@/components/Shell';
import { cardClass } from '@/components/ui';
import { api } from '@/lib/api';
import { countWishes, daysLeft, occasionDate, splitOccasions } from '@/lib/gifts';
import { formatDateKey } from '@/lib/dates';
import { useNewShortcut } from '@/lib/useNewShortcut';
import type { GiftOccasion, Member } from '@/types';

const rowClass = `${cardClass} flex min-h-[68px] w-full items-center gap-3 p-3 hover:bg-tint`;

function OccasionCard({ occasion, members, today }: { occasion: GiftOccasion; members: Member[]; today: string }) {
  const { user } = useShell();
  const nameOf = (id: string | null) => members.find((m) => m.id === id)?.full_name ?? 'alguien';
  const about =
    occasion.kind === 'general'
      ? 'Todos regalan a todos'
      : occasion.kind === 'birthday'
        ? occasion.honoree_id === user.id
          ? 'Para ti'
          : `Para ${nameOf(occasion.honoree_id)}`
        : occasion.drawn
          ? 'Sorteo hecho'
          : 'Sorteo sin hacer';
  const left = occasion.date && daysLeft(occasion.date, today);
  const mine = occasion.surprise
    ? 'Es una sorpresa'
    : occasion.recipient_id
      ? `Te ha tocado ${nameOf(occasion.recipient_id)}`
      : occasion.my_picks > 0
        ? occasion.my_picks === 1
          ? 'Has elegido 1 regalo'
          : `Has elegido ${occasion.my_picks} regalos`
        : occasion.kind !== 'secret_santa'
          ? 'Aún no has elegido nada'
          : null;
  return (
    <Link href={`/gifts/occasions/${occasion.id}`} className={rowClass}>
      <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-tint text-primary">
        <GiftIcon />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words font-semibold leading-tight">{occasion.name}</span>
        <span className="block break-words text-sm text-muted">
          {[occasion.date && occasionDate(occasion.date, today), about, left].filter(Boolean).join(' · ')}
        </span>
        {mine && <span className="block break-words text-sm font-semibold text-primary">{mine}</span>}
      </span>
      <ChevronRightIcon size={18} />
    </Link>
  );
}

export default function GiftsPage() {
  const router = useRouter();
  const [adding, setAdding] = useState(false);
  const load = useCallback(async () => {
    const [overview, members] = await Promise.all([api.gifts.overview(), api.members.list()]);
    return { overview, members };
  }, []);
  const { data, loading, error } = useLoad(load, 'los regalos');
  const openAdd = () => setAdding(true);
  useNewShortcut(openAdd);

  if (loading) return <LoadingScreen title="Regalos" label="Cargando los regalos..." />;

  const today = formatDateKey(new Date());
  const { upcoming, past } = splitOccasions(data?.overview.occasions ?? [], today);
  const mine = data?.overview.mine;

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar title="Regalos">
        {data && (
          <span className="max-lg:hidden">
            <AddButton label="Nueva ocasión" onClick={openAdd} />
          </span>
        )}
      </TopBar>

      {error && <ErrorBanner message={error} />}

      {data && mine && (
        <div className="flex w-full flex-col gap-3 px-4 pb-4 pt-1 md:grid md:grid-cols-2 md:items-start lg:gap-5 lg:px-7 lg:pt-4">
          <div className="flex min-w-0 flex-col gap-3">
            <Link href="/gifts/mine" className={rowClass}>
              <span className="min-w-0 flex-1">
                <span className="block font-display text-xl font-bold leading-tight">Mi lista de deseos</span>
                <span className="block text-sm text-muted">
                  {mine.wanted === 1 ? '1 deseo' : `${mine.wanted} deseos`} ·{' '}
                  {mine.avoid === 1 ? '1 cosa a evitar' : `${mine.avoid} cosas a evitar`}
                </span>
              </span>
              <ChevronRightIcon size={18} />
            </Link>

            <h2 className="font-display text-[19px] font-bold">Ocasiones</h2>
            {upcoming.length === 0 && <p className="text-[15px] text-muted">No hay ninguna ocasión a la vista.</p>}
            {upcoming.map((occasion) => (
              <OccasionCard key={occasion.id} occasion={occasion} members={data.members} today={today} />
            ))}
            {past.length > 0 && (
              <>
                <h2 className="font-display text-[19px] font-bold">Ya pasadas</h2>
                {past.map((occasion) => (
                  <OccasionCard key={occasion.id} occasion={occasion} members={data.members} today={today} />
                ))}
              </>
            )}

          </div>

          {data.overview.members.length === 0 ? (
            <div className="hidden min-w-0 flex-col gap-3 md:flex">
              <h2 className="font-display text-[19px] font-bold">Listas de los demás</h2>
              <p className="text-[15px] text-muted">Cuando haya más personas en casa, verás aquí sus listas.</p>
            </div>
          ) : (
            <div className="flex min-w-0 flex-col gap-3">
              <h2 className="font-display text-[19px] font-bold">Listas de los demás</h2>
              {data.overview.members.map((member) => {
                const name = data.members.find((m) => m.id === member.id)?.full_name ?? '';
                return (
                  <Link key={member.id} href={`/gifts/people/${member.id}`} className={rowClass}>
                    <Avatar name={name} />
                    <span className="min-w-0 flex-1">
                      <span className="block break-words font-semibold leading-tight">{name}</span>
                      <span className="block text-sm text-muted">{countWishes(member.wishes)}</span>
                    </span>
                    <ChevronRightIcon size={18} />
                  </Link>
                );
              })}
            </div>
          )}
        </div>
      )}

      {data && <FloatingAddButton label="Nueva ocasión" onClick={openAdd} />}

      {adding && data && (
        <OccasionForm
          members={data.members}
          onSaved={(saved) => router.push(`/gifts/occasions/${saved.id}`)}
          onClose={() => setAdding(false)}
        />
      )}
    </div>
  );
}
