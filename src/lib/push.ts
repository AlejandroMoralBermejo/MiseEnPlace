// Browser side of Web Push. Everything here runs only in the client.
import { api } from './api';

export type PushState = 'unavailable' | 'ios-install' | 'unsupported' | 'denied' | 'off' | 'on';

export function getPushState(input: {
  /** The server has its keys. */
  available: boolean;
  /** iPhone or iPad running in the browser rather than from the home screen. */
  iosNotInstalled: boolean;
  supported: boolean;
  permission: NotificationPermission;
  /** This browser is subscribed and the server has it for this user. */
  subscribed: boolean;
}): PushState {
  if (!input.available) return 'unavailable';
  // Before `supported`: iOS hides the push API until the app is installed.
  if (input.iosNotInstalled) return 'ios-install';
  if (!input.supported) return 'unsupported';
  if (input.permission === 'denied') return 'denied';
  return input.subscribed && input.permission === 'granted' ? 'on' : 'off';
}

export const pushSupported = () =>
  'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;

export function decodeKey(base64Url: string): Uint8Array<ArrayBuffer> {
  const binary = atob(base64Url.replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

export async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const registration = await navigator.serviceWorker.getRegistration('/');
  return (await registration?.pushManager.getSubscription()) ?? null;
}

/** False for a subscription made with keys the server no longer uses: it can never be sent to. */
export function usesKey(subscription: PushSubscription, publicKey: string): boolean {
  const key = subscription.options.applicationServerKey;
  if (!key) return true;
  const actual = new Uint8Array(key);
  const expected = decodeKey(publicKey);
  return actual.length === expected.length && actual.every((byte, i) => byte === expected[i]);
}

export const registerWorker = () => navigator.serviceWorker.register('/sw.js', { scope: '/' });

/** The permission must already be granted: asking for it has to happen right on the click. */
export async function enablePush(publicKey: string) {
  await registerWorker();
  const registration = await navigator.serviceWorker.ready;
  const existing = await registration.pushManager.getSubscription();
  if (existing && !usesKey(existing, publicKey)) await existing.unsubscribe();
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: decodeKey(publicKey),
  });
  const { keys } = subscription.toJSON();
  try {
    const preferences = await api.push.subscribe({
      endpoint: subscription.endpoint,
      keys: { p256dh: keys?.p256dh ?? '', auth: keys?.auth ?? '' },
    });
    return { endpoint: subscription.endpoint, preferences };
  } catch (error) {
    await subscription.unsubscribe();
    throw error;
  }
}

export async function disablePush(): Promise<void> {
  const subscription = await currentSubscription();
  if (!subscription) return;
  // The browser goes first to silent: whatever happens to the server row, nothing arrives again.
  const { endpoint } = subscription;
  await subscription.unsubscribe();
  await api.push.unsubscribe(endpoint);
}

/** Best effort, and bounded: signing out must work even when push does not. */
export async function disablePushForSignOut(): Promise<void> {
  const timeout = new Promise<void>((resolve) => setTimeout(resolve, 3000));
  await Promise.race([disablePush(), timeout]).catch(() => {});
}
