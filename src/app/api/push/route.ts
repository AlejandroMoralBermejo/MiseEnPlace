import { authRoute, json } from '@/server/http/route';
import { pushConfig, pushEnabled } from '@/server/push/config';

export const dynamic = 'force-dynamic';

// The image is built without the environment, so the public key reaches the client from here.
export const GET = authRoute({ enabled: pushEnabled }, async () => json({ public_key: pushConfig()!.publicKey }));
