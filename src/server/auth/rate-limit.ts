// State lives in memory: fine for the single-container deployment, but it resets on
// restart and would have to move to a shared store if the app were ever replicated.

const MAX_KEYS = 10_000;

export function createRateLimiter({
  limit,
  windowMs,
  now = Date.now,
}: {
  limit: number;
  windowMs: number;
  now?: () => number;
}) {
  const hits = new Map<string, number[]>();

  const recent = (key: string) => {
    const cutoff = now() - windowMs;
    const list = (hits.get(key) ?? []).filter((at) => at > cutoff);
    if (list.length) hits.set(key, list);
    else hits.delete(key);
    return list;
  };

  return {
    isLimited: (key: string) => recent(key).length >= limit,
    record(key: string) {
      if (hits.size >= MAX_KEYS) {
        for (const stored of [...hits.keys()]) recent(stored);
      }
      hits.set(key, [...recent(key), now()]);
    },
    /** Forgets the latest hit of a key. */
    refund(key: string) {
      recent(key).pop();
    },
    reset(key: string) {
      hits.delete(key);
    },
  };
}

/**
 * Failed logins: 5 per ip+email and 30 per ip every 15 minutes. An attempt is counted
 * before the password is checked, so parallel requests cannot slip past the limit.
 */
export function createLoginLimiter(now: () => number = Date.now) {
  const windowMs = 15 * 60 * 1000;
  const byPair = createRateLimiter({ limit: 5, windowMs, now });
  const byIp = createRateLimiter({ limit: 30, windowMs, now });
  const pair = (ip: string, email: string) => `${ip}|${email}`;

  return {
    /** False when the attempt must be rejected. */
    tryAttempt(ip: string, email: string): boolean {
      if (byPair.isLimited(pair(ip, email)) || byIp.isLimited(ip)) return false;
      byPair.record(pair(ip, email));
      byIp.record(ip);
      return true;
    },
    succeed(ip: string, email: string) {
      byPair.reset(pair(ip, email));
      byIp.refund(ip);
    },
  };
}

/**
 * Takes the LAST X-Forwarded-For entry: the one written by the reverse proxy in front of
 * the app. Earlier entries come from the client and can be forged (see DEPLOY.md).
 */
export function clientIp(request: Request): string {
  return request.headers.get('x-forwarded-for')?.split(',').at(-1)?.trim() || 'unknown';
}
