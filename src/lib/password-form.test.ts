import { describe, expect, it } from 'vitest';
import { passwordFormError } from './password-form';

describe('passwordFormError', () => {
  it('requires twelve characters', () => {
    expect(passwordFormError('short', 'short')).toMatch('al menos 12');
  });

  it('requires both new passwords to match', () => {
    expect(passwordFormError('abcdefghijkl', 'abcdefghijkm')).toMatch('no coinciden');
    expect(passwordFormError('abcdefghijkl', 'abcdefghijkl')).toBeNull();
  });
});
