import type { LinkPreview } from '../../lib/link-preview';
import { MAX_UPLOAD_BYTES } from '../../lib/uploads';
import type { Db } from '../db/client';
import { AppError } from '../errors';
import { safeFetch, UnsafeFetchError, type Network } from '../net/safe-fetch';
import { createUpload } from '../repos/uploads';
import { decodeHtml, parsePage } from './parse';

const MAX_HTML_BYTES = 1_500_000;

// One answer for every cause, so the endpoint cannot be used to probe what exists where.
const previewFailed = () =>
  new AppError(422, 'PREVIEW_FAILED', 'No se pudo leer ese enlace. Rellena los datos a mano.');

const reason = (error: unknown) =>
  error instanceof UnsafeFetchError ? error.reason : ((error as NodeJS.ErrnoException).code ?? 'error');

async function readPage(url: string, network: Network) {
  try {
    const page = await safeFetch(url, {
      ...network,
      accept: 'text/html,application/xhtml+xml',
      contentTypes: ['text/html', 'application/xhtml+xml'],
      maxBytes: MAX_HTML_BYTES,
      // The metadata sits near the top; the rest of a huge page is not needed.
      truncate: true,
    });
    return parsePage(decodeHtml(page.body, page.contentType), page.url);
  } catch (error) {
    // The reason only: links can carry personal data.
    console.warn(`Link preview failed: ${reason(error)}`);
    throw previewFailed();
  }
}

/** Stores the product photo. Null when there is none or it cannot be had. */
async function savePhoto(db: Db, tenantId: string, userId: string, url: string | null, network: Network) {
  if (!url) return null;
  try {
    const image = await safeFetch(url, {
      ...network,
      accept: 'image/webp,image/jpeg,image/png',
      maxBytes: MAX_UPLOAD_BYTES,
    });
    // createUpload decides by the bytes whether this is an image at all.
    return (await createUpload(db, tenantId, userId, image.body)).id;
  } catch (error) {
    console.warn(`Link preview photo skipped: ${reason(error)}`);
    return null;
  }
}

export async function buildLinkPreview(
  db: Db,
  tenantId: string,
  userId: string,
  url: string,
  network: Network = {}
): Promise<LinkPreview> {
  const { title, price, currency, image } = await readPage(url, network);
  if (title === null && price === null && image === null) throw previewFailed();
  return { title, price, currency, photo_id: await savePhoto(db, tenantId, userId, image, network) };
}
