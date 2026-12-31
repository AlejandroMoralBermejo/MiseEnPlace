import { CloseIcon } from './Icons';

export function ErrorBanner({ message, onDismiss }: { message: string; onDismiss?: () => void }) {
  return (
    <div
      role="alert"
      className="fixed left-4 right-4 top-4 z-[60] mx-auto flex max-w-xl items-center gap-2.5 rounded-xl bg-danger-tint py-2.5 pl-3.5 pr-2 text-danger shadow-lg"
    >
      <p className="min-w-0 flex-1 break-words py-1 text-sm font-semibold">{message}</p>
      {onDismiss && (
        <button
          type="button"
          onClick={onDismiss}
          aria-label="Cerrar aviso"
          className="flex h-11 w-11 flex-none items-center justify-center rounded-xl"
        >
          <CloseIcon size={18} />
        </button>
      )}
    </div>
  );
}
