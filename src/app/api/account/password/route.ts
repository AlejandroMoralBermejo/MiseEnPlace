import { passwordChangeLimiter } from '@/server/auth/limits';
import { changePassword } from '@/server/auth/service';
import { AppError } from '@/server/errors';
import { authRoute, noContent } from '@/server/http/route';
import { passwordSchema } from '@/server/http/schemas';

export const dynamic = 'force-dynamic';

export const POST = authRoute({ body: passwordSchema }, async ({ db, user, sessionId, body }) => {
  if (passwordChangeLimiter.isLimited(user.id)) {
    throw new AppError(429, 'RATE_LIMITED', 'Demasiados intentos. Prueba más tarde.');
  }
  passwordChangeLimiter.record(user.id);
  await changePassword(db, {
    userId: user.id,
    sessionId,
    current: body.current_password,
    next: body.new_password,
  });
  passwordChangeLimiter.reset(user.id);
  return noContent();
});
