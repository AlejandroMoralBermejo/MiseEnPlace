'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { LoadingScreen } from '@/components/Dialog';
import { ErrorBanner } from '@/components/ErrorBanner';
import { ChevronLeftIcon } from '@/components/Icons';
import { TopBar } from '@/components/Shell';
import { cardClass, iconButtonClass, primaryButtonClass, secondaryButtonClass } from '@/components/ui';
import { api, ApiError, errorMessage, type PushPreferences } from '@/lib/api';
import { currentSubscription, disablePush, enablePush, getPushState, pushSupported, usesKey } from '@/lib/push';
import { useInstallMode } from '@/lib/useInstallPrompt';

interface Device {
  /** Null when the server has no keys. */
  publicKey: string | null;
  supported: boolean;
  permission: NotificationPermission;
  subscription: { endpoint: string; preferences: PushPreferences } | null;
}

async function readDevice(): Promise<Device> {
  const supported = pushSupported();
  const permission = supported ? Notification.permission : 'default';
  let publicKey: string;
  try {
    publicKey = (await api.push.config()).public_key;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) {
      return { publicKey: null, supported, permission, subscription: null };
    }
    throw error;
  }
  const current = await currentSubscription();
  const preferences =
    current && usesKey(current, publicKey) ? (await api.push.status(current.endpoint)).subscription : null;
  return {
    publicKey,
    supported,
    permission,
    subscription: current && preferences ? { endpoint: current.endpoint, preferences } : null,
  };
}

const noteClass = `${cardClass} flex flex-col gap-2 p-4`;

function Switch({
  label,
  checked,
  disabled,
  onChange,
}: {
  label: string;
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className="flex min-h-[60px] w-full items-center gap-3.5 px-3.5 py-2 text-left font-semibold hover:bg-tint disabled:opacity-50"
    >
      <span className="min-w-0 flex-1">{label}</span>
      <span
        aria-hidden="true"
        className={`flex h-7 w-12 flex-none items-center rounded-full border p-0.5 ${
          checked ? 'justify-end border-primary bg-primary' : 'justify-start border-line bg-surface'
        }`}
      >
        <span className={`h-[22px] w-[22px] rounded-full ${checked ? 'bg-on-primary' : 'bg-muted'}`} />
      </span>
    </button>
  );
}

export default function NotificationsPage() {
  const [device, setDevice] = useState<Device | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const installMode = useInstallMode();

  useEffect(() => {
    readDevice()
      .then(setDevice)
      .catch((loadError) => setError(`No se pudo comprobar el estado de los avisos: ${errorMessage(loadError)}`))
      .finally(() => setLoading(false));
  }, []);

  const run = async (failure: string, action: () => Promise<void>) => {
    setBusy(true);
    setNotice(null);
    setError(null);
    try {
      await action();
    } catch (actionError) {
      setError(`${failure}: ${errorMessage(actionError)}`);
    }
    setBusy(false);
  };

  const enable = () =>
    run('No se pudieron activar los avisos', async () => {
      // First thing on the click: browsers ignore a permission request made any later.
      const permission = await Notification.requestPermission();
      const subscription = permission === 'granted' ? await enablePush(device!.publicKey!) : null;
      setDevice((prev) => prev && { ...prev, permission, subscription });
    });

  const disable = () =>
    run('No se pudieron desactivar los avisos', async () => {
      try {
        await disablePush();
      } finally {
        setDevice(await readDevice());
      }
    });

  const change = (patch: Partial<PushPreferences>) =>
    run('No se pudo guardar el cambio', async () => {
      const { endpoint } = device!.subscription!;
      const preferences = await api.push.setPreferences(endpoint, patch);
      setDevice((prev) => prev && { ...prev, subscription: { endpoint, preferences } });
    });

  const sendTest = () =>
    run('No se pudo enviar el aviso', async () => {
      const { sent } = await api.push.test();
      if (sent > 0) setNotice('Aviso enviado. Debería llegar en unos segundos.');
      else {
        setError('El aviso no se pudo entregar. Desactiva los avisos en este dispositivo y vuelve a activarlos.');
        setDevice(await readDevice());
      }
    });

  if (loading || installMode === null) {
    return <LoadingScreen title="Avisos" label="Cargando..." />;
  }

  const state =
    device &&
    getPushState({
      available: device.publicKey !== null,
      iosNotInstalled: installMode === 'ios',
      supported: device.supported,
      permission: device.permission,
      subscribed: device.subscription !== null,
    });

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar
        title="Avisos"
        leading={
          <Link href="/account" aria-label="Volver" className={iconButtonClass}>
            <ChevronLeftIcon />
          </Link>
        }
      />
      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      <div className="flex w-full flex-col gap-3.5 px-4 pb-[calc(1.25rem_+_env(safe-area-inset-bottom))] pt-1 lg:max-w-xl lg:px-7 lg:pt-4">
        <p className="text-sm text-muted">Avisos de tus tareas. Se activan en cada dispositivo por separado.</p>

        {state === 'unavailable' && <p className={noteClass}>Los avisos no están disponibles en este servidor.</p>}
        {state === 'unsupported' && <p className={noteClass}>Este navegador no admite avisos.</p>}
        {state === 'ios-install' && (
          <div className={noteClass}>
            <p>En iPhone y iPad los avisos solo funcionan con la app en la pantalla de inicio.</p>
            <p className="text-[15px] text-muted">
              En Safari, pulsa <strong className="text-ink">Compartir</strong> y luego{' '}
              <strong className="text-ink">Añadir a pantalla de inicio</strong>. Después abre la app desde su icono y
              vuelve aquí.
            </p>
          </div>
        )}
        {state === 'denied' && (
          <div className={noteClass}>
            <p>Has bloqueado los avisos en este dispositivo.</p>
            <p className="text-[15px] text-muted">
              Para recibirlos, abre los ajustes del navegador (o del teléfono, si usas la app instalada), permite las
              notificaciones de este sitio y vuelve a esta pantalla.
            </p>
          </div>
        )}
        {state === 'off' && (
          <button type="button" onClick={enable} disabled={busy} className={primaryButtonClass}>
            {busy ? 'Activando...' : 'Activar avisos en este dispositivo'}
          </button>
        )}
        {state === 'on' && (
          <>
            <div className={`${cardClass} divide-y divide-soft overflow-hidden`}>
              <Switch
                label="Cuando me asignan una tarea"
                checked={device!.subscription!.preferences.notify_assigned}
                disabled={busy}
                onChange={(checked) => change({ notify_assigned: checked })}
              />
              <Switch
                label="Resumen de mis tareas a las 9:00"
                checked={device!.subscription!.preferences.notify_daily}
                disabled={busy}
                onChange={(checked) => change({ notify_daily: checked })}
              />
            </div>
            <button type="button" onClick={sendTest} disabled={busy} className={secondaryButtonClass}>
              Enviar aviso de prueba
            </button>
            {notice && <p role="status" className="text-sm font-semibold text-success">{notice}</p>}
            <button type="button" onClick={disable} disabled={busy} className={secondaryButtonClass}>
              Desactivar en este dispositivo
            </button>
          </>
        )}
      </div>
    </div>
  );
}
