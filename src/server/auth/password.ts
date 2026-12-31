import { hash, verify } from '@node-rs/argon2';
import bcrypt from 'bcryptjs';

// OWASP argon2id baseline. Keep in sync with scripts/create-user.mjs.
const ARGON2_OPTIONS = { memoryCost: 19456, timeCost: 2, parallelism: 1 };

const BCRYPT_PREFIX = /^\$2[aby]\$/;

export function hashPassword(password: string): Promise<string> {
  // argon2id is the library's default algorithm.
  return hash(password, ARGON2_OPTIONS);
}

/** Accepts argon2 hashes and the bcrypt ones imported from Supabase. */
export async function verifyPassword(
  storedHash: string,
  password: string
): Promise<{ ok: boolean; needsRehash: boolean }> {
  try {
    if (BCRYPT_PREFIX.test(storedHash)) {
      const ok = await bcrypt.compare(password, storedHash);
      return { ok, needsRehash: ok };
    }
    return { ok: await verify(storedHash, password), needsRehash: false };
  } catch {
    // Malformed or unusable hash.
    return { ok: false, needsRehash: false };
  }
}
