import { authRoute, json } from '@/server/http/route';
import { pushEndpointSchema } from '@/server/http/schemas';
import { pushEnabled } from '@/server/push/config';
import { getPreferences } from '@/server/repos/push';

export const dynamic = 'force-dynamic';

// A POST so the endpoint stays out of URLs and access logs.
export const POST = authRoute({ enabled: pushEnabled, body: pushEndpointSchema }, async ({ db, user, body }) =>
  json({ subscription: await getPreferences(db, user.id, body.endpoint) })
);
