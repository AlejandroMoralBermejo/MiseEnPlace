import { createLoginLimiter, createRateLimiter } from './rate-limit';

export const loginLimiter = createLoginLimiter();
export const registerLimiter = createRateLimiter({ limit: 5, windowMs: 60 * 60 * 1000 });
/** Guards the current-password check against a stolen session. */
export const passwordChangeLimiter = createRateLimiter({ limit: 5, windowMs: 15 * 60 * 1000 });
/** Adding people and resetting their passwords, per owner: also slows down probing for emails. */
export const houseMemberLimiter = createRateLimiter({ limit: 20, windowMs: 15 * 60 * 1000 });
