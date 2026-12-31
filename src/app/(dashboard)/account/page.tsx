'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { Avatar } from '@/components/Avatar';
import { LoadingScreen } from '@/components/Dialog';
import { ErrorBanner } from '@/components/ErrorBanner';
import { BellIcon, ChevronRightIcon, DownloadIcon, LockIcon, PaletteIcon, SignOutIcon } from '@/components/Icons';
import { TopBar } from '@/components/Shell';
import { cardClass, dangerOutlineButtonClass, fieldClass, labelClass, primaryButtonClass } from '@/components/ui';
import { cleanName } from '@/lib/format';
import { promptInstall, useInstallMode } from '@/lib/useInstallPrompt';
import { api, errorMessage } from '@/lib/api';
import { disablePushForSignOut } from '@/lib/push';
import type { SessionUser } from '@/server/auth/types';

const rowClass = 'flex min-h-[60px] w-full items-center gap-3.5 px-3.5 py-2 text-left font-semibold hover:bg-tint';

export default function AccountPage() {
  const [name, setName] = useState('');
  const [profile, setProfile] = useState<SessionUser | null>(null);
  const [showInstallHelp, setShowInstallHelp] = useState(false);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const installMode = useInstallMode();
  const router = useRouter();

  useEffect(() => {
    const loadProfile = async () => {
      try {
        const { user } = await api.auth.me();
        setName(user.full_name);
        setProfile(user);
      } catch (fetchError) {
        setError(`No se pudo cargar tu nombre: ${errorMessage(fetchError)}`);
      }
      setLoading(false);
    };
    loadProfile();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const fullName = cleanName(name);
    if (!fullName) return;
    setSaving(true);
    setSaved(false);
    setError(null);

    try {
      await api.account.update(fullName);
    } catch (saveError) {
      setError(`No se pudo guardar el nombre: ${errorMessage(saveError)}`);
      setSaving(false);
      return;
    }

    setName(fullName);
    setProfile((prev) => prev && { ...prev, full_name: fullName });
    setSaved(true);
    setSaving(false);
    // Re-renders the server layout so the sidebar shows the new name.
    router.refresh();
  };

  const handleSignOut = async () => {
    await disablePushForSignOut();
    try {
      await api.auth.logout();
    } catch (signOutError) {
      setError(`No se pudo cerrar sesión: ${errorMessage(signOutError)}`);
      return;
    }
    router.push('/login');
    router.refresh();
  };

  if (loading) {
    return <LoadingScreen title="Mi cuenta" label="Cargando..." />;
  }

  const displayName = profile?.full_name || profile?.email || '';
  const canInstall = installMode && installMode !== 'installed';

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar title="Mi cuenta" />
      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      <div className="flex w-full flex-1 flex-col gap-3.5 px-4 pb-[calc(1.25rem_+_env(safe-area-inset-bottom))] pt-1 md:grid md:grid-cols-2 md:content-start md:items-start lg:gap-5 lg:px-7 lg:pt-4">
        {profile && (
          <div className="flex items-center gap-3.5 py-1 md:col-span-2">
            <Avatar name={displayName} large />
            <div className="min-w-0 flex-1">
              <p className="break-words font-display text-2xl font-bold leading-tight">{displayName}</p>
              <p className="truncate text-sm text-muted">{profile.email}</p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} className={`${cardClass} flex flex-col gap-3 px-4 py-3.5`}>
          <div>
            <label htmlFor="full-name" className={labelClass}>Tu nombre</label>
            <input
              id="full-name"
              type="text"
              autoComplete="name"
              value={name}
              onChange={(e) => { setName(e.target.value); setSaved(false); }}
              required
              className={fieldClass}
            />
          </div>
          <button type="submit" disabled={saving || !cleanName(name)} className={primaryButtonClass}>
            {saving ? 'Guardando...' : 'Guardar nombre'}
          </button>
          {saved && <p role="status" className="text-sm font-semibold text-success">Nombre guardado</p>}
        </form>

        <div className={`${cardClass} divide-y divide-soft overflow-hidden`}>
          <Link href="/account/appearance" className={rowClass}>
            <PaletteIcon />
            <span className="min-w-0 flex-1">
              <span className="block">Apariencia</span>
              <span className="block text-sm font-normal text-muted">Color, letra y tamaño del texto</span>
            </span>
            <ChevronRightIcon size={18} />
          </Link>
          <Link href="/account/notifications" className={rowClass}>
            <BellIcon />
            <span className="min-w-0 flex-1">
              <span className="block">Avisos</span>
              <span className="block text-sm font-normal text-muted">Notificaciones de tus tareas en este dispositivo</span>
            </span>
            <ChevronRightIcon size={18} />
          </Link>
          <Link href="/account/password" className={rowClass}>
            <LockIcon />
            <span className="min-w-0 flex-1">Cambiar contraseña</span>
            <ChevronRightIcon size={18} />
          </Link>
          {canInstall && (
            <div>
              <button
                type="button"
                onClick={installMode === 'prompt' ? promptInstall : () => setShowInstallHelp((shown) => !shown)}
                aria-expanded={installMode === 'prompt' ? undefined : showInstallHelp}
                className={rowClass}
              >
                <DownloadIcon />
                <span className="min-w-0 flex-1">
                  <span className="block">Instalar app</span>
                  <span className="block text-sm font-normal text-muted">Ábrela desde la pantalla de inicio</span>
                </span>
                <ChevronRightIcon size={18} />
              </button>
              {showInstallHelp && installMode === 'ios' && (
                <p className="px-3.5 pb-3 text-[15px] text-muted">
                  En Safari, pulsa <strong className="text-ink">Compartir</strong> y luego{' '}
                  <strong className="text-ink">Añadir a pantalla de inicio</strong>.
                </p>
              )}
              {showInstallHelp && installMode === 'manual' && (
                <p className="px-3.5 pb-3 text-[15px] text-muted">
                  Abre el menú del navegador y pulsa <strong className="text-ink">Instalar app</strong> o{' '}
                  <strong className="text-ink">Añadir a pantalla de inicio</strong>.
                </p>
              )}
            </div>
          )}
        </div>

        <button type="button" onClick={handleSignOut} className={`mt-auto ${dangerOutlineButtonClass} md:col-span-2 md:justify-self-start md:px-10`}>
          <SignOutIcon />
          Cerrar sesión
        </button>
      </div>
    </div>
  );
}
