'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Drawer, Sidebar } from '@/components/Menu';
import { ShellContext } from '@/components/Shell';
import type { SessionUser } from '@/server/auth/types';

export function DashboardShell({ user, children }: { user: SessionUser; children: React.ReactNode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPath, setMenuPath] = useState(pathname);
  const openerRef = useRef<HTMLElement | null>(null);

  // Also covers the browser's back button. Adjusted during render rather than in an effect.
  if (menuPath !== pathname) {
    setMenuPath(pathname);
    setMenuOpen(false);
  }

  const openMenu = useCallback(() => {
    openerRef.current = document.activeElement as HTMLElement | null;
    setMenuOpen(true);
  }, []);
  const closeMenu = useCallback(() => setMenuOpen(false), []);

  // Focus goes back to the menu button, once the page is no longer inert.
  useEffect(() => {
    if (menuOpen) return;
    openerRef.current?.focus();
    openerRef.current = null;
  }, [menuOpen]);

  return (
    <ShellContext.Provider value={{ user, menuOpen, openMenu }}>
      {/* inert keeps focus and screen readers inside the open drawer. */}
      <div className="flex min-h-dvh" inert={menuOpen}>
        <Sidebar />
        <main className="min-w-0 flex-1">{children}</main>
      </div>
      {menuOpen && <Drawer onClose={closeMenu} />}
    </ShellContext.Provider>
  );
}
