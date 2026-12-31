import { PlusIcon } from './Icons';

/** The round blue "+" used wherever something new is created in place. `compact` matches a row of pills. */
export function AddButton({
  label,
  compact = false,
  ...props
}: { label: string; compact?: boolean } & React.ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button"
      {...props}
      aria-label={label}
      className={`flex ${compact ? 'h-11 w-11' : 'h-[52px] w-[52px]'} flex-none items-center justify-center rounded-full bg-primary text-on-primary hover:opacity-90 disabled:opacity-50`}
    >
      <PlusIcon size={compact ? 22 : 24} />
    </button>
  );
}

/** The page-level "+": floats at the bottom right on phones, sits in the top bar on desktop. */
export function FloatingAddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <div className="pointer-events-none sticky bottom-0 z-10 mt-auto flex flex-none justify-end px-4 pb-[calc(1.25rem_+_env(safe-area-inset-bottom))] pt-3 lg:hidden">
      <span className="pointer-events-auto rounded-full shadow-lg shadow-ink/20">
        <AddButton label={label} onClick={onClick} />
      </span>
    </div>
  );
}
