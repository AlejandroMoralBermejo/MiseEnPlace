'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { prepareImage, UNREADABLE_IMAGE_MESSAGE } from '@/lib/images';
import { uploadUrl } from '@/lib/uploads';
import type { PhotoDraft } from '@/types';
import { CameraIcon, CloseIcon } from './Icons';
import { labelClass, secondaryButtonClass } from './ui';

function Preview({ photo, photo_id }: PhotoDraft) {
  // The object URL lives exactly as long as the picture is on screen.
  const show = useCallback(
    (img: HTMLImageElement | null) => {
      if (!img) return;
      const url = photo ? URL.createObjectURL(photo) : uploadUrl(photo_id!);
      img.src = url;
      return () => {
        if (photo) URL.revokeObjectURL(url);
      };
    },
    [photo, photo_id]
  );
  // eslint-disable-next-line @next/next/no-img-element -- private or blob: images that next/image cannot fetch
  return <img ref={show} alt="Vista previa de la foto" className="max-h-56 w-full rounded-xl bg-soft object-contain" />;
}

/** A form block to take or pick one photo. The picture is shrunk here and uploaded on save. */
export function PhotoField({
  value,
  onChange,
  onBusyChange,
  disabled = false,
}: {
  value: PhotoDraft;
  onChange: (photo: PhotoDraft) => void;
  onBusyChange: (busy: boolean) => void;
  disabled?: boolean;
}) {
  const [processing, setProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
    };
  }, []);

  const hasPhoto = !!(value.photo || value.photo_id);
  const busy = processing || disabled;

  const pick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Cleared so picking the same file again is noticed.
    event.target.value = '';
    if (!file) return;
    setError(null);
    setProcessing(true);
    onBusyChange(true);
    try {
      const photo = await prepareImage(file);
      // A form that was closed meanwhile must not hand its photo to the next one.
      if (mounted.current) onChange({ photo, photo_id: null });
    } catch (pickError) {
      if (mounted.current) setError(pickError instanceof Error ? pickError.message : UNREADABLE_IMAGE_MESSAGE);
    }
    if (mounted.current) setProcessing(false);
    onBusyChange(false);
  };

  return (
    <div role="group" aria-label="Foto" className="flex flex-col gap-2">
      <span aria-hidden="true" className={`${labelClass} mb-0!`}>Foto (opcional)</span>
      {hasPhoto && <Preview {...value} />}
      <div className="grid grid-cols-2 gap-2">
        <button type="button" onClick={() => camera.current?.click()} disabled={busy} className={`${secondaryButtonClass} px-3! text-center leading-tight`}>
          <CameraIcon size={20} />
          Hacer foto
        </button>
        <button type="button" onClick={() => gallery.current?.click()} disabled={busy} className={`${secondaryButtonClass} px-3! text-center text-[15px] leading-tight`}>
          Elegir de la galería
        </button>
      </div>
      {hasPhoto && (
        <button
          type="button"
          onClick={() => {
            setError(null);
            onChange({ photo: null, photo_id: null });
          }}
          disabled={busy}
          className="flex min-h-11 items-center justify-center gap-1.5 self-center rounded-xl px-3 text-[15px] font-bold text-danger hover:bg-danger-tint disabled:opacity-50"
        >
          <CloseIcon size={18} />
          Quitar foto
        </button>
      )}
      <input ref={camera} type="file" accept="image/*" capture="environment" onChange={pick} aria-label="Archivo de la cámara" className="hidden" />
      <input ref={gallery} type="file" accept="image/*" onChange={pick} aria-label="Archivo de la galería" className="hidden" />
      {processing && <p role="status" className="text-sm text-muted">Preparando la foto…</p>}
      {error && <p role="alert" className="text-sm font-medium text-danger">{error}</p>}
    </div>
  );
}
