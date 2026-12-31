export interface PushConfig {
  publicKey: string;
  privateKey: string;
  subject: string;
}

const isKey = (value: string, bytes: number) =>
  /^[A-Za-z0-9_-]+$/.test(value) && Buffer.from(value, 'base64url').length === bytes;

/** Null turns push notifications off: a variable is missing or is not what web-push accepts. */
export function pushConfig(env: Record<string, string | undefined> = process.env): PushConfig | null {
  const publicKey = env.VAPID_PUBLIC_KEY?.trim() ?? '';
  const privateKey = env.VAPID_PRIVATE_KEY?.trim() ?? '';
  const subject = env.VAPID_SUBJECT?.trim() ?? '';
  if (!isKey(publicKey, 65) || !isKey(privateKey, 32) || !/^(https:\/\/|mailto:)./.test(subject)) return null;
  return { publicKey, privateKey, subject };
}

export const pushEnabled = () => pushConfig() !== null;
