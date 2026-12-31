import { loginLimiter } from '@/server/auth/limits';
import { clientIp } from '@/server/auth/rate-limit';
import { authenticate, normalizeEmail } from '@/server/auth/service';
import { createSession } from '@/server/auth/session';
import { AppError } from '@/server/errors';
import { json, publicRoute } from '@/server/http/route';
import { loginSchema } from '@/server/http/schemas';

export const dynamic = 'force-dynamic';

export const POST = publicRoute({ body: loginSchema }, async ({ request, db, body }) => {
  const ip = clientIp(request);
  const email = normalizeEmail(body.email);
  if (!loginLimiter.tryAttempt(ip, email)) {
    throw new AppError(429, 'RATE_LIMITED', 'Demasiados intentos. Prueba más tarde.');
  }
  const user = await authenticate(db, email, body.password);
  if (!user) throw new AppError(401, 'BAD_CREDENTIALS', 'Correo o contraseña incorrectos');
  loginLimiter.succeed(ip, email);
  await createSession(user.id);
  return json({ user });
});
