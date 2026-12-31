import { createLoginLimiter, createRateLimiter } from './rate-limit';

export const loginLimiter = createLoginLimiter();
export const registerLimiter = createRateLimiter({ limit: 5, windowMs: 60 * 60 * 1000 });
/** Guards the current-password check against a stolen session. */
export const passwordChangeLimiter = createRateLimiter({ limit: 5, windowMs: 15 * 60 * 1000 });
/** Adding people and resetting their passwords, per owner: also slows down probing for emails. */
export const houseMemberLimiter = createRateLimiter({ limit: 20, windowMs: 15 * 60 * 1000 });
/** Photo uploads per user: each one writes up to 5 MB to disk. */
export const uploadLimiter = createRateLimiter({ limit: 60, windowMs: 15 * 60 * 1000 });
/** Test notifications per user: each one is a request to a push service for every device. */
export const pushTestLimiter = createRateLimiter({ limit: 5, windowMs: 10 * 60 * 1000 });
/** Link previews per user: each one makes the server fetch a page and maybe store a photo. */
export const linkPreviewLimiter = createRateLimiter({ limit: 30, windowMs: 15 * 60 * 1000 });
