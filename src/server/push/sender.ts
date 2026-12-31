import webpush from 'web-push';
import { pushConfig } from './config';

export interface PushTarget {
  endpoint: string;
  p256dh: string;
  auth: string;
}

export interface PushPayload {
  title: string;
  body: string;
  /** Same-origin path opened when the notification is tapped. */
  url: string;
  tag: string;
}

/** 'gone' means the browser dropped the subscription. */
export type SendResult = 'sent' | 'gone' | 'failed';

/** The network boundary: tests pass their own. */
export type PushSender = (target: PushTarget, payload: PushPayload, ttlSeconds: number) => Promise<SendResult>;

/** Null when push notifications are off. */
export function webPushSender(): PushSender | null {
  const config = pushConfig();
  if (!config) return null;
  return async ({ endpoint, p256dh, auth }, payload, ttlSeconds) => {
    try {
      await webpush.sendNotification({ endpoint, keys: { p256dh, auth } }, JSON.stringify(payload), {
        TTL: ttlSeconds,
        urgency: 'normal',
        timeout: 10_000,
        vapidDetails: config,
      });
      return 'sent';
    } catch (error) {
      const status = (error as { statusCode?: number }).statusCode;
      if (status === 404 || status === 410) return 'gone';
      // The error object carries the endpoint: only the status is logged.
      console.error('Push notification failed:', status ?? 'no response');
      return 'failed';
    }
  };
}
