import bcrypt from 'bcryptjs';
import { describe, expect, it } from 'vitest';
import { hashPassword, verifyPassword } from './password';

const PASSWORD = 'synthetic-password-1';

describe('passwords', () => {
  it('hashes with argon2id and the OWASP parameters', async () => {
    const hash = await hashPassword(PASSWORD);

    expect(hash).toMatch(/^\$argon2id\$v=19\$m=19456,t=2,p=1\$/);
    expect(await verifyPassword(hash, PASSWORD)).toEqual({ ok: true, needsRehash: false });
    expect(await verifyPassword(hash, 'wrong')).toEqual({ ok: false, needsRehash: false });
  });

  it.each(['$2a$', '$2b$', '$2y$'])('accepts a legacy %s bcrypt hash and asks for a rehash', async (prefix) => {
    const hash = prefix + bcrypt.hashSync(PASSWORD, 4).slice(4);

    expect(await verifyPassword(hash, PASSWORD)).toEqual({ ok: true, needsRehash: true });
    expect(await verifyPassword(hash, 'wrong')).toEqual({ ok: false, needsRehash: false });
  });

  it('refuses an unusable hash instead of throwing', async () => {
    expect(await verifyPassword('!', PASSWORD)).toEqual({ ok: false, needsRehash: false });
  });
});
