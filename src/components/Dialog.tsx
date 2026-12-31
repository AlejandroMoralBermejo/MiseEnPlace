'use client';

import { useId } from 'react';
import { CloseIcon } from './Icons';
import { TopBar } from './Shell';
import { dangerButtonClass, iconButtonClass, primaryButtonClass, secondaryButtonClass } from './ui';

// Full screen on a phone, centered window from the desktop breakpoint up.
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
  return (
    <div className="fixed inset-0 z-50 flex justify-center overflow-y-auto bg-ground lg:bg-ink/50 lg:p-8">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex min-h-full w-full flex-col lg:my-auto lg:min-h-0 lg:max-w-lg lg:rounded-3xl lg:bg-ground"
      >
        <div className="flex min-h-[60px] flex-none items-center gap-1 px-2 lg:pt-2">
          <button type="button" onClick={onClose} aria-label="Cerrar" className={iconButtonClass}>
            <CloseIcon />
          </button>
          <h2 id={titleId} className="min-w-0 flex-1 font-display text-2xl font-bold leading-tight">
            {title}
          </h2>
        </div>
        {children}
      </div>
    </div>
  );
}

/** A bottom sheet on a phone, a centered card from the desktop breakpoint up. */
export function Sheet({ title, children }: { title: string; children: React.ReactNode }) {
  const titleId = useId();
  return (
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-ink/50 lg:items-center lg:p-6">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className="flex max-h-[90dvh] w-full flex-col gap-3 overflow-y-auto rounded-t-3xl bg-surface px-5 pb-[calc(1.5rem_+_env(safe-area-inset-bottom))] pt-3 lg:max-w-md lg:rounded-3xl lg:pt-6"
      >
        <span aria-hidden="true" className="h-1 w-10 flex-none self-center rounded-full bg-soft lg:hidden" />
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
  return (
    <div
      className={`fixed inset-0 z-50 flex justify-center bg-ink/50 ${
        sheet ? 'items-end lg:items-center lg:p-6' : 'items-center p-6'
      }`}
    >
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby={titleId}
        className={`flex max-h-[90dvh] w-full flex-col gap-3 overflow-y-auto bg-surface px-5 ${
          sheet
            ? 'rounded-t-3xl pb-[calc(1.5rem_+_env(safe-area-inset-bottom))] pt-3 lg:max-w-md lg:rounded-3xl lg:pt-6'
            : 'max-w-sm rounded-3xl pb-5 pt-6'
        }`}
      >
        {sheet && <span aria-hidden="true" className="h-1 w-10 flex-none self-center rounded-full bg-soft lg:hidden" />}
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
