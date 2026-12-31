'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { fieldClass, labelClass, primaryButtonClass } from '@/components/ui';
import { Logo } from '@/components/Icons';
import { api, errorMessage } from '@/lib/api';

export function LoginForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(true);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const router = useRouter();

  // Cargar email recordado al iniciar
  useEffect(() => {
    const savedEmail = localStorage.getItem('remembered_email');
    if (savedEmail) {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- localStorage is unavailable during SSR
      setEmail(savedEmail);
      setRememberMe(true);
    }
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    // Guardar email si recuerdan
    if (rememberMe) {
      localStorage.setItem('remembered_email', email);
    } else {
      localStorage.removeItem('remembered_email');
    }

    try {
      await api.auth.login(email, password);
    } catch (loginError) {
      setError(errorMessage(loginError));
      setLoading(false);
      return;
    }

    router.push('/home');
    router.refresh();
  };

  return (
    <div className="flex min-h-dvh justify-center px-6 pb-6 pt-[72px] lg:items-center lg:pt-6">
      <main className="flex w-full max-w-[380px] flex-col gap-3.5 self-start lg:self-center">
        <div className="flex flex-col items-center gap-2.5 pb-5 text-center">
          <Logo size={64} />
          <h1 className="font-display text-[34px] font-bold leading-tight">MiseEnPlace</h1>
          <p className="text-muted">La cocina de casa, organizada.</p>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col gap-3.5">
          {error && (
            <p role="alert" className="rounded-xl bg-danger-tint p-3 text-sm font-semibold text-danger">
              {error}
            </p>
          )}

          <div>
            <label htmlFor="email" className={labelClass}>Correo</label>
            <input
              id="email"
              type="email"
              autoComplete="email"
              placeholder="nombre@ejemplo.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              className={fieldClass}
            />
          </div>

          <div>
            <label htmlFor="password" className={labelClass}>Contraseña</label>
            <input
              id="password"
              type="password"
              autoComplete="current-password"
              placeholder="Tu contraseña"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              className={fieldClass}
            />
          </div>

          <label className="flex min-h-11 cursor-pointer items-center gap-2.5 text-[15px]">
            <input
              id="remember"
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
              className="h-6 w-6 accent-primary"
            />
            Recordar usuario
          </label>

          <button type="submit" disabled={loading} className={primaryButtonClass}>
            {loading ? 'Entrando...' : 'Entrar'}
          </button>
        </form>
      </main>
    </div>
  );
}
