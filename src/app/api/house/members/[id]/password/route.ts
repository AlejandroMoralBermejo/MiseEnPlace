import { houseMemberLimiter } from '@/server/auth/limits';
import { AppError } from '@/server/errors';
import { authRoute, noContent } from '@/server/http/route';
import { houseMemberPasswordSchema } from '@/server/http/schemas';
import { setMemberPassword } from '@/server/repos/house';

export const dynamic = 'force-dynamic';

export const POST = authRoute<typeof houseMemberPasswordSchema, { id: string }>(
  { id: 'uuid', body: houseMemberPasswordSchema },
  async ({ db, user, params, body }) => {
    if (houseMemberLimiter.isLimited(user.id)) {
      throw new AppError(429, 'RATE_LIMITED', 'Demasiados intentos. Prueba más tarde.');
    }
    houseMemberLimiter.record(user.id);
    await setMemberPassword(db, user, params.id, body.password);
    return noContent();
  }
);
