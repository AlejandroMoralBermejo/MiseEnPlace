'use client';

import { useEffect, useRef } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { BoxIcon, CalendarIcon, CartIcon, CloseIcon, GiftIcon, HomeIcon, Logo, SignOutIcon, TasksIcon, UserIcon, UsersIcon } from '@/components/Icons';
import { Avatar } from '@/components/Avatar';
import { MENU_ID, useShell } from '@/components/Shell';
import { iconButtonClass } from '@/components/ui';
import { api } from '@/lib/api';
import { disablePushForSignOut } from '@/lib/push';
import { useScrollLock } from '@/lib/useScrollLock';

const mainLinks = [
  { href: '/home', label: 'Inicio', Icon: HomeIcon },
  { href: '/calendar', label: 'Calendario', Icon: CalendarIcon },
  { href: '/shopping', label: 'Compras', Icon: CartIcon },
  { href: '/inventory', label: 'Inventario', Icon: BoxIcon },
  { href: '/tasks', label: 'Tareas', Icon: TasksIcon },
  { href: '/gifts', label: 'Regalos', Icon: GiftIcon },
];
const accountLinks = [
  { href: '/account', label: 'Mi cuenta', Icon: UserIcon },
  { href: '/house', label: 'Casa', Icon: UsersIcon },
];

function MenuLinks({ links, onNavigate }: { links: typeof mainLinks; onNavigate?: () => void }) {
  const pathname = usePathname();
  return links.map(({ href, label, Icon }) => {
    const active = pathname === href || pathname.startsWith(`${href}/`);
    return (
      <Link
        key={href}
        href={href}
        onClick={onNavigate}
        aria-current={active ? 'page' : undefined}
        className={`flex min-h-[52px] items-center gap-3.5 rounded-[14px] px-3.5 text-[17px] font-semibold lg:min-h-12 lg:text-base ${
          active ? 'bg-tint text-primary' : 'hover:bg-ground'
        }`}
      >
        <Icon />
        {label}
      </Link>
    );
  });
}

function MenuBody({ onNavigate }: { onNavigate?: () => void }) {
  const router = useRouter();

  const handleSignOut = async () => {
    // Needs the session, so it goes first. It never throws.
    await disablePushForSignOut();
    // If it fails the session is still alive, and /login sends the user straight back.
    await api.auth.logout().catch(() => {});
    router.push('/login');
    router.refresh();
  };

  return (
    <>
      <nav aria-label="Principal" className="flex flex-col gap-1">
        <MenuLinks links={mainLinks} onNavigate={onNavigate} />
        <hr className="mx-3.5 my-1.5 border-soft" />
        <MenuLinks links={accountLinks} onNavigate={onNavigate} />
      </nav>
      <button
        type="button"
        onClick={handleSignOut}
        className="mt-auto flex min-h-[52px] flex-none items-center gap-3.5 rounded-[14px] px-3.5 text-left text-[17px] font-semibold text-danger hover:bg-danger-tint lg:text-base"
      >
        <SignOutIcon />
        Cerrar sesión
      </button>
    </>
  );
}

function UserSummary() {
  const { user } = useShell();
  const name = user.full_name || user.email;
  return (
    <div className="flex items-center gap-3 px-3.5 pb-3.5 pt-2.5">
      <Avatar name={name} />
      <p className="min-w-0 flex-1 truncate font-semibold">{name}</p>
    </div>
  );
}

function Brand() {
  return (
    <p className="flex min-w-0 flex-1 items-center gap-2.5 font-display text-[21px] font-bold">
      <Logo size={28} />
      Copelia
    </p>
  );
}

export function Sidebar() {
  return (
    <aside className="sticky top-0 hidden h-dvh w-[248px] flex-none flex-col gap-1 overflow-y-auto border-r border-soft bg-surface px-3 py-5 lg:flex">
      <div className="flex px-3.5 pb-2">
        <Brand />
      </div>
      <UserSummary />
      <MenuBody />
    </aside>
  );
}

export function Drawer({ onClose }: { onClose: () => void }) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useScrollLock();

  useEffect(() => {
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    };
    // The drawer does not exist on desktop: leaving it open would keep the page behind it inert.
    const desktop = window.matchMedia('(min-width: 1024px)');
    document.addEventListener('keydown', onKeyDown);
    desktop.addEventListener('change', onClose);
    return () => {
      document.removeEventListener('keydown', onKeyDown);
      desktop.removeEventListener('change', onClose);
    };
  }, [onClose]);

  return (
    <div className="fixed inset-0 z-40 lg:hidden">
      <div aria-hidden="true" onClick={onClose} className="absolute inset-0 bg-ink/50" />
      <div
        id={MENU_ID}
        role="dialog"
        aria-modal="true"
        aria-label="Menú principal"
        className="relative flex h-full w-[316px] max-w-[85vw] flex-col gap-1 overflow-y-auto overscroll-contain bg-surface px-2.5 pb-[calc(1.25rem_+_env(safe-area-inset-bottom))] pt-3"
      >
        <div className="flex min-h-[52px] items-center gap-2 pl-3.5">
          <Brand />
          <button ref={closeRef} type="button" onClick={onClose} aria-label="Cerrar menú" className={iconButtonClass}>
            <CloseIcon />
          </button>
        </div>
        <UserSummary />
        <MenuBody onNavigate={onClose} />
      </div>
    </div>
  );
}
