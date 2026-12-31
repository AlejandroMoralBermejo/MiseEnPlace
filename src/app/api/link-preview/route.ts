import { linkPreviewLimiter } from '@/server/auth/limits';
import { AppError } from '@/server/errors';
import { authRoute, json } from '@/server/http/route';
import { linkPreviewSchema } from '@/server/http/schemas';
import { buildLinkPreview } from '@/server/link-preview/preview';

export const dynamic = 'force-dynamic';

export const POST = authRoute({ body: linkPreviewSchema }, async ({ db, user, body }) => {
  if (linkPreviewLimiter.isLimited(user.id)) {
    throw new AppError(429, 'RATE_LIMITED', 'Has leído muchos enlaces seguidos. Espera unos minutos.');
  }
  linkPreviewLimiter.record(user.id);
  return json(await buildLinkPreview(db, user.tenant_id, user.id, body.url));
});
