import { notFound } from '@/server/errors';
import { authRoute, json, noContent } from '@/server/http/route';
import { pushEndpointSchema, pushPreferencesSchema, pushSubscribeSchema } from '@/server/http/schemas';
import { pushEnabled } from '@/server/push/config';
import { deleteSubscription, saveSubscription, setPreferences } from '@/server/repos/push';

export const dynamic = 'force-dynamic';

export const PUT = authRoute({ enabled: pushEnabled, body: pushSubscribeSchema }, async ({ db, user, body }) =>
  json(await saveSubscription(db, user.tenant_id, user.id, body))
);

export const PATCH = authRoute({ enabled: pushEnabled, body: pushPreferencesSchema }, async ({ db, user, body }) => {
  const preferences = await setPreferences(db, user.id, body.endpoint, body);
  if (!preferences) throw notFound();
  return json(preferences);
});

export const DELETE = authRoute({ enabled: pushEnabled, body: pushEndpointSchema }, async ({ db, user, body }) => {
  await deleteSubscription(db, user.id, body.endpoint);
  return noContent();
});
