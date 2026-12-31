'use client';

import { useEffect } from 'react';
import { api } from '@/lib/api';
import { currentSubscription, registerWorker } from '@/lib/push';

/**
 * On load, keeps the worker of an existing subscription up to date. A subscription that the server does not
 * have for this user (someone else signed in on this browser) is dropped, so their notices stop arriving.
 */
export function PushRegistrar() {
  useEffect(() => {
    const check = async () => {
      const subscription = await currentSubscription();
      if (!subscription) return;
      await registerWorker();
      const { subscription: stored } = await api.push.status(subscription.endpoint);
      if (!stored) await subscription.unsubscribe();
    };
    // Offline, or push turned off on the server: leave things as they are.
    check().catch(() => {});
  }, []);

  return null;
}
