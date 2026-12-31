'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ErrorBanner } from '@/components/ErrorBanner';
import { ChevronLeftIcon } from '@/components/Icons';
import { PageFooter, TopBar } from '@/components/Shell';
import { fieldClass, iconButtonClass, labelClass, primaryButtonClass } from '@/components/ui';
import { api, errorMessage } from '@/lib/api';
import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH, passwordFormError } from '@/lib/password-form';

const emptyForm = { current: '', next: '', repeated: '' };

const fields = [
  { key: 'current', label: 'Contraseña actual', autoComplete: 'current-password' },
  { key: 'next', label: 'Contraseña nueva', autoComplete: 'new-password' },
  { key: 'repeated', label: 'Repite la contraseña nueva', autoComplete: 'new-password' },
] as const;

export default function PasswordPage() {
  const [form, setForm] = useState(emptyForm);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaved(false);
    const invalid = passwordFormError(form.next, form.repeated);
    setError(invalid);
    if (invalid) return;

    setSaving(true);
    try {
      await api.account.changePassword(form.current, form.next);
      setForm(emptyForm);
      setSaved(true);
    } catch (saveError) {
      setError(`No se pudo cambiar la contraseña: ${errorMessage(saveError)}`);
    }
    setSaving(false);
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar
        title="Cambiar contraseña"
        leading={
          <Link href="/account" aria-label="Volver" className={iconButtonClass}>
            <ChevronLeftIcon />
          </Link>
        }
      />
      {error && <ErrorBanner message={error} onDismiss={() => setError(null)} />}

      <form onSubmit={handleSubmit} className="flex flex-1 flex-col md:max-w-xl lg:flex-none">
        <div className="flex flex-col gap-3.5 px-6 pb-4 pt-1 lg:px-7 lg:pt-4">
          {fields.map(({ key, label, autoComplete }) => (
            <div key={key}>
              <label htmlFor={`password-${key}`} className={labelClass}>{label}</label>
              <input
                id={`password-${key}`}
                type="password"
                autoComplete={autoComplete}
                value={form[key]}
                onChange={(e) => { setForm({ ...form, [key]: e.target.value }); setSaved(false); }}
                required
                minLength={key === 'next' ? MIN_PASSWORD_LENGTH : undefined}
                maxLength={MAX_PASSWORD_LENGTH}
                aria-describedby={key === 'next' ? 'password-hint' : undefined}
                className={fieldClass}
              />
              {key === 'next' && (
                <p id="password-hint" className="mt-1.5 text-[13px] text-muted">Mínimo {MIN_PASSWORD_LENGTH} caracteres.</p>
              )}
            </div>
          ))}
          <p className="text-[15px] text-muted">
            Si entraste con una contraseña temporal, cámbiala aquí por una que solo sepas tú.
          </p>
          <p className="text-[15px] text-muted">Al cambiarla se cerrará la sesión en tus otros dispositivos.</p>
          {saved && <p role="status" className="font-semibold text-success">Contraseña cambiada</p>}
        </div>

        <PageFooter className="md:border-0 lg:static lg:mt-0 lg:border-0 lg:px-7">
          <button type="submit" disabled={saving} className={primaryButtonClass}>
            {saving ? 'Guardando...' : 'Cambiar contraseña'}
          </button>
        </PageFooter>
      </form>
    </div>
  );
}
