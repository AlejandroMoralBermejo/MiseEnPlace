import { MAX_UPLOAD_BYTES } from '@/lib/uploads';
import { uploadLimiter } from '@/server/auth/limits';
import { AppError } from '@/server/errors';
import { authRoute, json, readBytes } from '@/server/http/route';
import { createUpload } from '@/server/repos/uploads';

export const dynamic = 'force-dynamic';

// The body is the image itself, not multipart: that way the limit applies while it is read.
export const POST = authRoute({}, async ({ request, db, user }) => {
  if (uploadLimiter.isLimited(user.id)) {
    throw new AppError(429, 'RATE_LIMITED', 'Has subido muchas fotos seguidas. Espera unos minutos.');
  }
  uploadLimiter.record(user.id);
  const bytes = await readBytes(request, MAX_UPLOAD_BYTES, 'La foto no puede superar los 5 MB');
  return json(await createUpload(db, user.tenant_id, user.id, bytes), 201);
});
