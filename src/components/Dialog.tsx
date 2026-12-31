'use client';

import { useId } from 'react';
import { useScrollLock } from '@/lib/useScrollLock';
import { CloseIcon } from './Icons';
import { TopBar } from './Shell';
import { dangerButtonClass, iconButtonClass, primaryButtonClass, secondaryButtonClass } from './ui';

// Every overlay scrolls inside itself, without handing the gesture on to the page behind.
const scrollClass = 'overflow-y-auto overscroll-contain [scrollbar-width:thin]';

// Full screen on a phone, centered window from tablet width up. The title stays put and
// only the body scrolls; a PageFooter inside it stays pinned, casting a shadow over what it covers.
export function FormDialog({
  title,
  onClose,
  children,
}: {
  title: string;
  onClose: () => void;
  children: React.ReactNode;
}) {
  const titleId = useId();
  useScrollLock();
  return (
    <div className="fixed inset-0 z-50 flex justify-center bg-ground md:items-center md:bg-ink/50 md:p-8">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex h-full min-h-0 w-full flex-col md:h-auto md:max-h-full md:max-w-lg md:overflow-hidden md:rounded-3xl md:bg-ground"
      >
        <div className="flex min-h-[60px] flex-none items-center gap-1 px-2 md:pt-2">
          <button type="button" onClick={onClose} aria-label="Cerrar" className={iconButtonClass}>
            <CloseIcon />
          </button>
          <h2 id={titleId} className="min-w-0 flex-1 font-display text-2xl font-bold leading-tight">
            {title}
          </h2>
        </div>
        <div
          className={`flex min-h-0 flex-auto flex-col ${scrollClass} [&_[data-page-footer]]:shadow-[0_-8px_16px_-10px_rgb(20_32_58/0.25)]`}
        >
          {children}
        </div>
      </div>
    </div>
  );
}

/** A bottom sheet on a phone, a centered card from tablet width up. */
export function Sheet({ title, children }: { title: string; children: React.ReactNode }) {
  const titleId = useId();
  useScrollLock();
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 md:items-center md:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`flex max-h-[90dvh] w-full flex-col gap-3 ${scrollClass} rounded-t-3xl bg-surface px-5 pb-[calc(1.5rem_+_env(safe-area-inset-bottom))] pt-3 md:max-w-md md:rounded-3xl md:pt-6`}
      >
        <span aria-hidden="true" className="h-1 w-10 flex-none self-center rounded-full bg-soft md:hidden" />
        <h2 id={titleId} className="font-display text-2xl font-bold">
          {title}
        </h2>
        {children}
      </div>
    </div>
  );
}

/** Confirmation as a centered card, or as a bottom sheet for longer lists. */
export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  cancelLabel = 'Cancelar',
  danger = false,
  busy = false,
  sheet = false,
  error,
  onConfirm,
  onCancel,
}: {
  title: string;
  children: React.ReactNode;
  confirmLabel: string;
  cancelLabel?: string | null;
  danger?: boolean;
  busy?: boolean;
  sheet?: boolean;
  error?: string | null;
  onConfirm: () => void;
  onCancel?: () => void;
}) {
  const titleId = useId();
  useScrollLock();
  return (
    <div
      className={`fixed inset-0 z-50 flex justify-center bg-ink/50 ${
        sheet ? 'items-end md:items-center md:p-6' : 'items-center p-6'
      }`}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`flex max-h-[90dvh] w-full flex-col gap-3 ${scrollClass} bg-surface px-5 ${
          sheet
            ? 'rounded-t-3xl pb-[calc(1.5rem_+_env(safe-area-inset-bottom))] pt-3 md:max-w-md md:rounded-3xl md:pt-6'
            : 'max-w-sm rounded-3xl pb-5 pt-6'
        }`}
      >
        {sheet && <span aria-hidden="true" className="h-1 w-10 flex-none self-center rounded-full bg-soft md:hidden" />}
        <h2 id={titleId} className="font-display text-2xl font-bold">
          {title}
        </h2>
        <div className="text-[15px] leading-normal text-muted">{children}</div>
        {error && (
          <p role="alert" className="break-words text-sm font-medium text-danger">
            {error}
          </p>
        )}
        <div className="mt-1 flex flex-col gap-2.5">
          <button type="button" onClick={onConfirm} disabled={busy} className={danger ? dangerButtonClass : primaryButtonClass}>
            {busy ? 'Procesando...' : confirmLabel}
          </button>
          {cancelLabel && onCancel && (
            <button type="button" onClick={onCancel} disabled={busy} className={secondaryButtonClass}>
              {cancelLabel}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

export function LoadingScreen({ title, label }: { title: string; label: string }) {
  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar title={title} />
      <p className="flex flex-1 items-center justify-center text-lg font-medium text-muted">{label}</p>
    </div>
  );
}
