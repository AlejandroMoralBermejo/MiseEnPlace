/** Longest side of a photo after downscaling. */
export const MAX_IMAGE_SIDE = 1600;
const JPEG_QUALITY = 0.8;

export const UNREADABLE_IMAGE_MESSAGE =
  'No se pudo abrir esa imagen. Prueba con una foto JPG o PNG (puede que este navegador no lea fotos HEIC).';

/** Shrinks to fit a square of side `max`, never enlarging. */
export function fitWithin(width: number, height: number, max = MAX_IMAGE_SIDE) {
  const scale = Math.min(1, max / Math.max(width, height));
  return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
}

/**
 * Downscales and re-encodes a picture as JPEG before it leaves the device. Besides keeping
 * files small, redrawing it on a canvas drops all EXIF metadata, including the GPS location
 * where it was taken. The orientation is applied to the pixels first.
 */
export async function prepareImage(file: Blob): Promise<Blob> {
  const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' }).catch(() => {
    throw new Error(UNREADABLE_IMAGE_MESSAGE);
  });
  try {
    const { width, height } = fitWithin(bitmap.width, bitmap.height);
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    if (!context) throw new Error(UNREADABLE_IMAGE_MESSAGE);
    // JPEG has no transparency: without this, transparent areas come out black.
    context.fillStyle = '#ffffff';
    context.fillRect(0, 0, width, height);
    context.drawImage(bitmap, 0, 0, width, height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', JPEG_QUALITY));
    if (!blob) throw new Error(UNREADABLE_IMAGE_MESSAGE);
    return blob;
  } finally {
    bitmap.close();
  }
}
