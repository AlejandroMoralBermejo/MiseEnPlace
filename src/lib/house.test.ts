import { describe, expect, it } from 'vitest';
import { GENERATED_PASSWORD_LENGTH, PASSWORD_ALPHABET, generatePassword, memberActionError } from './house';
import { MIN_PASSWORD_LENGTH } from './password-form';

describe('generatePassword', () => {
  it('uses only the unambiguous alphabet and does not repeat itself', () => {
    const passwords = Array.from({ length: 50 }, () => generatePassword());

    for (const password of passwords) {
      expect(password).toHaveLength(GENERATED_PASSWORD_LENGTH);
      expect([...password].every((char) => PASSWORD_ALPHABET.includes(char))).toBe(true);
    }
    expect(new Set(passwords).size).toBe(passwords.length);
    expect(PASSWORD_ALPHABET).not.toMatch(/[0O1lI]/);
  });

  it('is never shorter than the minimum the server accepts', () => {
    expect(generatePassword(4)).toHaveLength(MIN_PASSWORD_LENGTH);
  });

  it('discards the bytes that would favour some characters', () => {
    let calls = 0;
    // 255 is past the last whole multiple of the alphabet: a modulo would accept it.
    const password = generatePassword(MIN_PASSWORD_LENGTH, (bytes) => bytes.fill(calls++ === 0 ? 255 : 0));

    expect(password).toBe(PASSWORD_ALPHABET[0].repeat(MIN_PASSWORD_LENGTH));
    expect(calls).toBe(2);
  });
});

describe('memberActionError', () => {
  it('lets only an owner act, and never on themselves', () => {
    expect(memberActionError({ id: 'a', role: 'owner' }, 'b')).toBeNull();
    expect(memberActionError({ id: 'a', role: 'owner' }, 'a')).toBe('SELF');
    expect(memberActionError({ id: 'a', role: 'member' }, 'b')).toBe('NOT_OWNER');
  });
});
