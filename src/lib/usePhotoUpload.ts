import { useCallback, useRef } from 'react';
import type { PhotoDraft } from '@/types';
import { api } from './api';

/**
 * Uploads the picked photo when its form is saved, so cancelling leaves nothing behind.
 * An upload survives a failed save and is reused on retry; `discard` removes it.
 */
export function usePhotoUpload() {
  const uploaded = useRef<{ blob: Blob; id: string } | null>(null);

  const discard = useCallback(() => {
    const unused = uploaded.current;
    uploaded.current = null;
    // Best effort: the server's cleanup removes whatever is left.
    if (unused) api.uploads.discard(unused.id).catch(() => {});
  }, []);

  /** The id to store for the draft, uploading it first if needed. */
  const resolve = useCallback(
    async ({ photo, photo_id }: PhotoDraft): Promise<string | null> => {
      if (!photo) return photo_id;
      if (uploaded.current?.blob === photo) return uploaded.current.id;
      discard();
      const { id } = await api.uploads.create(photo);
      uploaded.current = { blob: photo, id };
      return id;
    },
    [discard]
  );

  /** Call after saving with the id that was stored. */
  const commit = useCallback(
    (storedId: string | null) => {
      if (uploaded.current?.id === storedId) uploaded.current = null;
      else discard();
    },
    [discard]
  );

  return { resolve, commit, discard };
}
