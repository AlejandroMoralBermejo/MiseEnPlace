import { ApiError } from '@/lib/api';

const NETWORK_ERROR = 'No se pudo conectar con el servidor. Revisa tu conexión.';
const PREVIEW_ERROR = 'No se pudo leer ese enlace. Rellena los datos a mano.';

/** What a shop page publishes about a product. Any field can be missing. */
export interface LinkPreview {
  title: string | null;
  price: number | null;
  currency: string | null;
  /** An upload nothing references yet: attach it or discard it with `api.uploads.discard`. */
  photo_id: string | null;
}

export async function previewLink(url: string): Promise<LinkPreview> {
  let response: Response;
  try {
    response = await fetch('/api/link-preview', {
      method: 'POST',
      credentials: 'same-origin',
      cache: 'no-store',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ url }),
    });
  } catch {
    throw new ApiError(0, NETWORK_ERROR);
  }

  // A full page load on purpose, as in api.ts: it drops whatever the dead session left on screen.
  // eslint-disable-next-line @next/next/no-location-assign-relative-destination
  if (response.status === 401) window.location.assign('/login');

  const data = await response.json().catch(() => undefined);
  if (!response.ok || data === undefined) {
    // Only the rate limit has something more useful to say than "fill it in yourself".
    const message = response.status === 429 && typeof data?.error === 'string' ? data.error : PREVIEW_ERROR;
    throw new ApiError(response.status, message);
  }
  return data as LinkPreview;
}
