'use client';

import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ChevronLeftIcon, EyeOffIcon } from '@/components/Icons';
import { PhotoThumb } from '@/components/PhotoThumb';
import { iconButtonClass } from '@/components/ui';
import { ApiError, errorMessage } from '@/lib/api';
import { formatPrice, webUrl } from '@/lib/gifts';
import { useAutoRefresh } from '@/lib/useAutoRefresh';
import type { Wish } from '@/types';

/** Loads a screen's data and keeps it fresh. `load` must be stable (useCallback). */
export function useLoad<T>(load: () => Promise<T>, what: string) {
  const [data, setData] = useState<T | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    try {
      setData(await load());
      setError(null);
    } catch (fetchError) {
      // Dropped once the server says it is gone or not for this person; kept through a network blip.
      if (fetchError instanceof ApiError && (fetchError.status === 403 || fetchError.status === 404)) setData(null);
      setError(`No se pudo cargar ${what}: ${errorMessage(fetchError)}`);
    }
    setLoading(false);
  }, [load, what]);

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- state is only set after the await
    reload();
  }, [reload]);

  useAutoRefresh(reload);

  return { data, loading, error, reload };
}

export function BackLink({ href }: { href: string }) {
  return (
    <Link href={href} aria-label="Volver" className={iconButtonClass}>
      <ChevronLeftIcon />
    </Link>
  );
}

export function SecrecyNote({ children }: { children: React.ReactNode }) {
  return (
    <p className="flex gap-2.5 rounded-xl bg-tint p-3 text-[15px] leading-normal text-primary">
      <span className="flex-none">
        <EyeOffIcon />
      </span>
      <span className="min-w-0 break-words">{children}</span>
    </p>
  );
}

/** A wish as anyone reads it. `children` are its actions. */
export function WishDetails({ wish, children }: { wish: Wish; children?: React.ReactNode }) {
  // Checked again here so that no stored value can ever become a script link.
  const url = wish.url && webUrl(wish.url);
  return (
    <div className="flex items-start gap-3 p-3">
      {wish.photo_id && <PhotoThumb id={wish.photo_id} name={wish.name} />}
      <div className="min-w-0 flex-1">
        <p className="break-words font-semibold leading-tight">{wish.name}</p>
        <p className="text-sm text-muted">{wish.price === null ? 'Sin precio' : formatPrice(wish.price)}</p>
        {wish.description && <p className="mt-1 whitespace-pre-line break-words text-[15px] text-muted">{wish.description}</p>}
        {url && (
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            aria-label={`Ver en la tienda: ${wish.name}`}
            className="inline-flex min-h-11 items-center text-[15px] font-bold text-primary underline"
          >
            Ver en la tienda
          </a>
        )}
      </div>
      {children}
    </div>
  );
}
