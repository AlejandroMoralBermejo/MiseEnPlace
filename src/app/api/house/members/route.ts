import { houseMemberLimiter } from '@/server/auth/limits';
import { AppError } from '@/server/errors';
import { authRoute, json } from '@/server/http/route';
import { houseMemberSchema } from '@/server/http/schemas';
import { addMember } from '@/server/repos/house';

export const dynamic = 'force-dynamic';

export const POST = authRoute({ body: houseMemberSchema }, async ({ db, user, body }) => {
  if (houseMemberLimiter.isLimited(user.id)) {
    throw new AppError(429, 'RATE_LIMITED', 'Demasiados intentos. Prueba más tarde.');
  }
  houseMemberLimiter.record(user.id);
  return json(await addMember(db, user, body), 201);
});
