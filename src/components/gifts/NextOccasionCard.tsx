'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { ChevronRightIcon, GiftIcon } from '@/components/Icons';
import { cardClass } from '@/components/ui';
import { api } from '@/lib/api';
import { formatDateKey } from '@/lib/dates';
import { daysLeft, occasionDate, splitOccasions } from '@/lib/gifts';
import type { GiftOccasion } from '@/types';

/** The next dated occasion, for the home screen. Shows nothing if there is none or it cannot load. */
export function NextOccasionCard() {
  const [next, setNext] = useState<GiftOccasion | null>(null);

  useEffect(() => {
    api.gifts
      .overview()
      .then(({ occasions }) => {
        const { upcoming } = splitOccasions(occasions, formatDateKey(new Date()));
        setNext(upcoming.find((o) => o.date !== null) ?? null);
      })
      .catch(() => {});
  }, []);

  if (!next?.date) return null;
  const today = formatDateKey(new Date());
  return (
    <Link href={`/gifts/occasions/${next.id}`} className={`${cardClass} flex min-h-[68px] items-center gap-3 p-3 hover:bg-tint`}>
      <span className="flex h-11 w-11 flex-none items-center justify-center rounded-xl bg-tint text-primary">
        <GiftIcon />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block break-words font-semibold leading-tight">{next.name}</span>
        <span className="block text-sm text-muted">
          {occasionDate(next.date, today)} · {daysLeft(next.date, today)}
        </span>
      </span>
      <ChevronRightIcon size={18} />
    </Link>
  );
}
