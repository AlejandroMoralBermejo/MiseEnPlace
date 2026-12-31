import { pushTestLimiter } from '@/server/auth/limits';
import { AppError } from '@/server/errors';
import { authRoute, json } from '@/server/http/route';
import { pushEnabled } from '@/server/push/config';
import { deliver } from '@/server/push/deliver';
import { testMessage } from '@/server/push/messages';
import { webPushSender } from '@/server/push/sender';
import { listSubscriptions } from '@/server/repos/push';

export const dynamic = 'force-dynamic';

export const POST = authRoute({ enabled: pushEnabled }, async ({ db, user }) => {
  if (pushTestLimiter.isLimited(user.id)) {
    throw new AppError(429, 'RATE_LIMITED', 'Demasiados avisos de prueba. Prueba más tarde.');
  }
  pushTestLimiter.record(user.id);
  const subscriptions = await listSubscriptions(db, user.tenant_id, user.id);
  return json({ sent: await deliver(db, subscriptions, testMessage, 5 * 60, webPushSender()!) });
});
