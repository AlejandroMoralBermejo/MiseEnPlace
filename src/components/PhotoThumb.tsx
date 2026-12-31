'use client';

import { useEffect, useRef, useState } from 'react';
import { uploadUrl } from '@/lib/uploads';
import { useScrollLock } from '@/lib/useScrollLock';
import { CloseIcon } from './Icons';
import { iconButtonClass } from './ui';

function PhotoViewer({ src, title, onClose }: { src: string; title: string; onClose: () => void }) {
  const close = useRef<HTMLButtonElement>(null);
  const [failed, setFailed] = useState(false);
  useScrollLock();

  useEffect(() => {
    const previous = document.activeElement as HTMLElement | null;
    close.current?.focus();
    return () => previous?.focus();
  }, []);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
      // The close button is the only control: focus stays on it.
      if (event.key === 'Tab') event.preventDefault();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/80 p-4" onClick={onClose}>
      <div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        onClick={(event) => event.stopPropagation()}
        className="flex max-h-full w-full max-w-2xl flex-col gap-2 rounded-3xl bg-surface p-3"
      >
        <div className="flex items-center gap-2">
          <h2 className="min-w-0 flex-1 truncate pl-2 font-display text-xl font-bold">{title}</h2>
          <button ref={close} type="button" onClick={onClose} aria-label="Cerrar" className={iconButtonClass}>
            <CloseIcon />
          </button>
        </div>
        {failed ? (
          <p role="alert" className="px-2 pb-4 text-[15px] text-muted">No se pudo cargar la foto.</p>
        ) : (
          // eslint-disable-next-line @next/next/no-img-element -- next/image cannot fetch a session-protected image
          <img src={src} alt={title} onError={() => setFailed(true)} className="min-h-0 w-full rounded-2xl object-contain" />
        )}
      </div>
    </div>
  );
}

/** A small square that opens the photo large. `name` is what it is a photo of. */
export function PhotoThumb({ id, name }: { id: string; name: string }) {
  const [open, setOpen] = useState(false);
  const src = uploadUrl(id);
  const title = `Foto de ${name}`;
  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        aria-label={`Ver foto de ${name}`}
        className="h-11 w-11 flex-none overflow-hidden rounded-[10px] bg-soft"
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- next/image cannot fetch a session-protected image */}
        <img src={src} alt="" loading="lazy" className="h-full w-full object-cover" />
      </button>
      {open && <PhotoViewer src={src} title={title} onClose={() => setOpen(false)} />}
    </>
  );
}
