import { MIN_PASSWORD_LENGTH } from './password-form';

export type Role = 'owner' | 'member';

export interface HouseMember {
  id: string;
  full_name: string;
  email: string;
  role: Role;
}

export interface House {
  name: string;
  members: HouseMember[];
}

export const OWNER_ONLY_MESSAGE = 'Solo quien administra la casa puede hacer esto';

/**
 * Why `actor` may not reset the password of, or remove, `targetId`; null when allowed.
 * Never acting on oneself also guarantees that a house keeps at least one owner.
 */
export function memberActionError(actor: { id: string; role: Role }, targetId: string): 'NOT_OWNER' | 'SELF' | null {
  if (actor.role !== 'owner') return 'NOT_OWNER';
  return actor.id === targetId ? 'SELF' : null;
}

/** Without the look-alikes 0 O 1 l I: the password is often copied by hand. */
export const PASSWORD_ALPHABET = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const GENERATED_PASSWORD_LENGTH = 16;

type FillRandom = (bytes: Uint8Array<ArrayBuffer>) => void;

export function generatePassword(
  length = GENERATED_PASSWORD_LENGTH,
  fill: FillRandom = (bytes) => crypto.getRandomValues(bytes),
): string {
  const size = Math.max(length, MIN_PASSWORD_LENGTH);
  // Bytes past the last whole multiple are discarded, so every character is equally likely.
  const limit = 256 - (256 % PASSWORD_ALPHABET.length);
  const bytes = new Uint8Array(size);
  let password = '';
  while (password.length < size) {
    fill(bytes);
    for (const byte of bytes) {
      if (byte < limit && password.length < size) password += PASSWORD_ALPHABET[byte % PASSWORD_ALPHABET.length];
    }
  }
  return password;
}
