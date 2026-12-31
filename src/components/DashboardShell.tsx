'use client';

import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import { BoxIcon, CalendarIcon, CartIcon, Logo, UserIcon } from '@/components/Icons';
import { api } from '@/lib/api';
import type { SessionUser } from '@/server/auth/types';

const navItems = [
  { href: '/calendar', label: 'Calendario', icon: <CalendarIcon /> },
  { href: '/inventory', label: 'Inventario', icon: <BoxIcon /> },
  { href: '/shopping', label: 'Compras', icon: <CartIcon /> },
  { href: '/account', label: 'Mi usuario', icon: <UserIcon /> },
];

export function DashboardShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  const router = useRouter();
  const pathname = usePathname();

  const handleSignOut = async () => {
    // If it fails the session is still alive, and /login sends the user straight back.
    await api.auth.logout().catch(() => {});
    router.push('/login');
    router.refresh();
  };

  return (
    <div className="flex min-h-screen">
      {/* Sidebar - Desktop */}
      <aside className="hidden w-56 flex-none flex-col gap-7 bg-surface px-4 py-7 lg:flex">
        <p className="flex items-center gap-2 px-3 font-display text-xl font-extrabold tracking-tight">
          <Logo size={26} />
          MiseEnPlace
        </p>
        <nav aria-label="Principal" className="flex flex-col gap-1">
          {navItems.map((item) => {
            const active = pathname === item.href;
            return (
              <Link
                key={item.href}
                href={item.href}
                aria-current={active ? 'page' : undefined}
                className={`flex min-h-12 items-center gap-3 rounded-xl px-3 transition-colors ${
                  active ? 'bg-primary font-semibold text-on-primary' : 'hover:bg-ground'
                }`}
              >
                {item.icon}
                {item.label}
              </Link>
            );
          })}
        </nav>
        <div className="mt-auto flex flex-col items-start gap-2 border-t border-line px-3 pt-4">
          <p className="max-w-full truncate text-[15px] font-medium">
            {user.full_name || user.email}
          </p>
          <button onClick={handleSignOut} className="min-h-11 text-[15px] font-medium text-muted hover:text-ink">
            Cerrar sesión
          </button>
        </div>
      </aside>

      {/* Mobile Bottom Nav */}
      <nav
        aria-label="Principal"
        className="fixed bottom-0 left-0 right-0 z-40 grid grid-cols-4 border-t border-line bg-ground pb-[env(safe-area-inset-bottom)] lg:hidden"
      >
        {navItems.map((item) => {
          const active = pathname === item.href;
          return (
            <Link
              key={item.href}
              href={item.href}
              aria-current={active ? 'page' : undefined}
              className={`flex min-h-[62px] flex-col items-center justify-center gap-1 text-[13px] ${
                active ? 'font-semibold text-primary' : ''
              }`}
            >
              {item.icon}
              {item.label}
            </Link>
          );
        })}
      </nav>

      {/* Main Content */}
      <main className="min-w-0 flex-1 pb-[calc(5.5rem_+_env(safe-area-inset-bottom))] lg:pb-0">
        {children}
      </main>
    </div>
  );
}
