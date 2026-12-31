export const MIN_PASSWORD_LENGTH = 12;
export const MAX_PASSWORD_LENGTH = 200;

/** Returns why the form cannot be sent, or null. The server checks the current password. */
export function passwordFormError(next: string, repeated: string): string | null {
  if (next.length < MIN_PASSWORD_LENGTH) return `La contraseña nueva debe tener al menos ${MIN_PASSWORD_LENGTH} caracteres`;
  if (next !== repeated) return 'Las contraseñas nuevas no coinciden';
  return null;
}
