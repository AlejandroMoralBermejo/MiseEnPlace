'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { Drawer, Sidebar } from '@/components/Menu';
import { MENU_ID, ShellContext } from '@/components/Shell';
import { useMenuSwipe } from '@/lib/useMenuSwipe';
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

  useMenuSwipe({ menuId: MENU_ID, menuOpen, openMenu, closeMenu });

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
        <main className="min-w-0 flex-1">
          {/* The one page width: every screen starts at the same x, centred in what the sidebar leaves. */}
          <div className="mx-auto w-full max-w-6xl">{children}</div>
        </main>
      </div>
      {menuOpen && <Drawer onClose={closeMenu} />}
    </ShellContext.Provider>
  );
}
