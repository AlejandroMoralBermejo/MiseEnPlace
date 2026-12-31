// Class strings shared by buttons, fields and cards.
export const fieldClass =
  'min-h-[50px] w-full min-w-0 rounded-xl border border-line bg-surface px-3.5 text-base text-ink outline-none placeholder:text-muted focus:border-primary focus:ring-2 focus:ring-primary/40';
export const textareaClass = `${fieldClass} resize-none py-3 leading-snug`;
export const labelClass = 'mb-1.5 block text-sm font-semibold';
const pillButtonClass =
  'inline-flex items-center justify-center gap-2 rounded-full px-5 font-semibold transition-opacity disabled:opacity-50';
export const primaryButtonClass = `${pillButtonClass} min-h-[52px] bg-primary font-bold text-on-primary hover:opacity-90`;
export const dangerButtonClass = `${pillButtonClass} min-h-[52px] bg-danger font-bold text-on-primary hover:opacity-90`;
export const secondaryButtonClass = `${pillButtonClass} min-h-[52px] border border-line text-ink hover:bg-surface`;
export const dangerOutlineButtonClass = `${pillButtonClass} min-h-[52px] border border-danger text-danger hover:bg-danger-tint`;
export const iconButtonClass =
  'flex h-11 w-11 flex-none items-center justify-center rounded-xl transition-colors hover:bg-tint disabled:opacity-40';
export const cardClass = 'rounded-2xl border border-soft bg-surface';
export const pillClass = (selected: boolean) =>
  `min-h-11 rounded-full border px-4 text-[15px] font-semibold ${
    selected ? 'border-primary bg-tint text-primary' : 'border-line bg-surface text-ink'
  }`;
