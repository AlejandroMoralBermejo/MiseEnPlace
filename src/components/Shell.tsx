'use client';

import { createContext, useContext } from 'react';
import { MenuIcon } from '@/components/Icons';
import { iconButtonClass } from '@/components/ui';
import type { SessionUser } from '@/server/auth/types';

export const MENU_ID = 'main-menu';

export interface ShellValue {
  user: SessionUser;
  menuOpen: boolean;
  openMenu: () => void;
}

export const ShellContext = createContext<ShellValue | null>(null);

export function useShell(): ShellValue {
  const value = useContext(ShellContext);
  if (!value) throw new Error('useShell needs DashboardShell');
  return value;
}

/** Screen header. `leading` replaces the menu button on screens that go back instead. */
export function TopBar({
  title,
  leading,
  children,
}: {
  title: string;
  leading?: React.ReactNode;
  children?: React.ReactNode;
}) {
  const { menuOpen, openMenu } = useShell();
  return (
    <header className="flex min-h-[60px] flex-none items-center gap-1 px-2 lg:flex-wrap lg:gap-3 lg:px-7 lg:pt-6">
      {leading ?? (
        <button
          type="button"
          onClick={openMenu}
          aria-label="Abrir menú"
          aria-expanded={menuOpen}
          aria-controls={menuOpen ? MENU_ID : undefined}
          className={`lg:hidden ${iconButtonClass}`}
        >
          <MenuIcon />
        </button>
      )}
      <h1 className="min-w-0 flex-1 truncate font-display text-2xl font-bold leading-tight lg:min-w-44 lg:text-[30px]">{title}</h1>
      {children}
    </header>
  );
}

/** Bar that keeps the screen's main action within reach of the thumb. */
export function PageFooter({ className = '', children }: { className?: string; children: React.ReactNode }) {
  return (
    <div
      data-page-footer
      className={`sticky bottom-0 z-10 mt-auto flex flex-none flex-col gap-2.5 border-t border-soft bg-ground px-4 pb-[calc(1.25rem_+_env(safe-area-inset-bottom))] pt-3 ${className}`}
    >
      {children}
    </div>
  );
}
