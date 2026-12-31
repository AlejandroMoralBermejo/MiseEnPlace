'use client';

import { useCallback, useState } from 'react';
import { AddButton, FloatingAddButton } from '@/components/AddButton';
import { LoadingScreen } from '@/components/Dialog';
import { ErrorBanner } from '@/components/ErrorBanner';
import { BackLink, SecrecyNote, useLoad, WishDetails } from '@/components/gifts/shared';
import { WishForm } from '@/components/gifts/WishForm';
import { PencilIcon } from '@/components/Icons';
import { TopBar } from '@/components/Shell';
import { cardClass, iconButtonClass } from '@/components/ui';
import { api } from '@/lib/api';
import type { WishKind } from '@/lib/gifts';
import { useNewShortcut } from '@/lib/useNewShortcut';
import type { Wish } from '@/types';

const TABS: { kind: WishKind; label: string; add: string; empty: string }[] = [
  { kind: 'wanted', label: 'Deseos', add: 'Añadir deseo', empty: 'Aún no has apuntado ningún deseo.' },
  { kind: 'avoid', label: 'Mejor evitar', add: 'Añadir algo a evitar', empty: 'No has apuntado nada que evitar.' },
];

export default function MyWishesPage() {
  const [tab, setTab] = useState<WishKind>('wanted');
  const [open, setOpen] = useState<{ wish?: Wish; kind?: WishKind } | null>(null);
  const load = useCallback(() => api.gifts.myWishes(), []);
  const { data: wishes, loading, error, reload } = useLoad(load, 'tu lista');
  const openAdd = () => setOpen({});
  useNewShortcut(openAdd);

  if (loading) return <LoadingScreen title="Mi lista de deseos" label="Cargando tu lista..." />;

  const current = TABS.find((t) => t.kind === tab)!;
  const countOf = (kind: WishKind) => (wishes ?? []).filter((wish) => wish.kind === kind).length;

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar title="Mi lista de deseos" leading={<BackLink href="/gifts" />} />

      {error && <ErrorBanner message={error} />}

      <div className="flex w-full flex-col gap-3 px-4 pb-4 pt-1 lg:px-7 lg:pt-4">
        {/* Tabs on a narrow screen; on desktop both lists sit side by side. */}
        <div role="tablist" className="flex lg:hidden">
          {TABS.map((t) => (
            <button
              key={t.kind}
              type="button"
              role="tab"
              aria-selected={tab === t.kind}
              onClick={() => setTab(t.kind)}
              className={`min-h-11 flex-1 border-b-[3px] font-bold ${
                tab === t.kind ? 'border-primary text-primary' : 'border-soft text-muted'
              }`}
            >
              {t.label} · {countOf(t.kind)}
            </button>
          ))}
        </div>
        <SecrecyNote>No verás qué te han elegido ni quién.</SecrecyNote>
        <div className="flex flex-col gap-3 lg:grid lg:grid-cols-2 lg:items-start lg:gap-5">
          {TABS.map((t) => {
            const shown = (wishes ?? []).filter((wish) => wish.kind === t.kind);
            return (
              <section key={t.kind} aria-label={t.label} className={`flex min-w-0 flex-col gap-3 ${tab === t.kind ? '' : 'max-lg:hidden'}`}>
                <div className="hidden items-center justify-between gap-2 lg:flex">
                  <h2 className="font-display text-[19px] font-bold">
                    {t.label} · {shown.length}
                  </h2>
                  <AddButton compact label={t.add} onClick={() => setOpen({ kind: t.kind })} />
                </div>
                {wishes && shown.length === 0 && <p className="text-[15px] text-muted">{t.empty}</p>}
                {shown.length > 0 && (
                  <ul className={`${cardClass} divide-y divide-soft overflow-hidden`}>
                    {shown.map((wish) => (
                      <li key={wish.id}>
                        <WishDetails wish={wish}>
                          <button
                            type="button"
                            onClick={() => setOpen({ wish })}
                            aria-label={`Editar ${wish.name}`}
                            className={`text-primary ${iconButtonClass}`}
                          >
                            <PencilIcon />
                          </button>
                        </WishDetails>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      </div>

      <FloatingAddButton label={current.add} onClick={openAdd} />

      {open && (
        <WishForm
          wish={open.wish}
          kind={open.wish?.kind ?? open.kind ?? tab}
          onSaved={() => {
            setOpen(null);
            reload();
          }}
          onClose={() => setOpen(null)}
        />
      )}
    </div>
  );
}
