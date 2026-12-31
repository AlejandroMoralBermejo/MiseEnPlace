import { registerLimiter } from '@/server/auth/limits';
import { clientIp } from '@/server/auth/rate-limit';
import { registerTenant } from '@/server/auth/service';
import { createSession } from '@/server/auth/session';
import { AppError } from '@/server/errors';
import { json, publicRoute } from '@/server/http/route';
import { registerSchema } from '@/server/http/schemas';

export const dynamic = 'force-dynamic';

// Switched off unless explicitly enabled.
const enabled = () => process.env.REGISTRATION_ENABLED === 'true';

export const POST = publicRoute({ enabled, body: registerSchema }, async ({ request, db, body }) => {
  const ip = clientIp(request);
  if (registerLimiter.isLimited(ip)) {
    throw new AppError(429, 'RATE_LIMITED', 'Demasiados intentos. Prueba más tarde.');
  }
  registerLimiter.record(ip);
  const user = await registerTenant(db, body);
  await createSession(user.id);
  return json({ user }, 201);
});
