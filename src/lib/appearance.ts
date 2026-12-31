// Per-device look of the app. The client writes the cookie, the root layout reads it and turns it
// into data attributes on <html>; globals.css holds the matching overrides.
export const APPEARANCE_COOKIE = 'mep_prefs';
const MAX_AGE_SECONDS = 400 * 24 * 60 * 60;

export const ACCENTS = [
  { id: 'blue', label: 'Azul', primary: '#2747d8', onPrimary: '#ffffff', tint: '#e3e9fb' },
  { id: 'sky', label: 'Océano', primary: '#0a6590', onPrimary: '#ffffff', tint: '#dcf0fa' },
  { id: 'teal', label: 'Turquesa', primary: '#0b6e68', onPrimary: '#ffffff', tint: '#d9f0ee' },
  { id: 'green', label: 'Verde', primary: '#12703a', onPrimary: '#ffffff', tint: '#ddf1e4' },
  { id: 'brick', label: 'Teja', primary: '#a8430c', onPrimary: '#ffffff', tint: '#fbe8dc' },
  { id: 'raspberry', label: 'Frambuesa', primary: '#b81d62', onPrimary: '#ffffff', tint: '#fbe4ee' },
  { id: 'purple', label: 'Ciruela', primary: '#8b2a9e', onPrimary: '#ffffff', tint: '#f5e3f8' },
  { id: 'violet', label: 'Violeta', primary: '#6d32d9', onPrimary: '#ffffff', tint: '#ede6fc' },
] as const;

/** `sample` previews each option whatever the current choice is. */
export const FONTS = [
  { id: 'default', label: 'Clásica', hint: 'Outfit y Plus Jakarta Sans', sample: 'var(--font-outfit)' },
  { id: 'system', label: 'Del dispositivo', hint: 'La letra de tu móvil u ordenador', sample: 'system-ui, sans-serif' },
  { id: 'serif', label: 'Con serifa', hint: 'Lora, como en un libro', sample: 'var(--font-lora)' },
  { id: 'legible', label: 'Alta legibilidad', hint: 'Atkinson Hyperlegible', sample: 'var(--font-atkinson)' },
] as const;

export const TEXT_SIZES = [
  { id: 'small', label: 'Pequeño' },
  { id: 'normal', label: 'Normal' },
  { id: 'large', label: 'Grande' },
  { id: 'xlarge', label: 'Muy grande' },
] as const;

export type Appearance = {
  accent: (typeof ACCENTS)[number]['id'];
  font: (typeof FONTS)[number]['id'];
  text: (typeof TEXT_SIZES)[number]['id'];
};

export const DEFAULT_APPEARANCE: Appearance = { accent: 'blue', font: 'default', text: 'normal' };

function pick<T extends string>(options: readonly { id: T }[], value: string | undefined, fallback: T): T {
  return options.find((option) => option.id === value)?.id ?? fallback;
}

export function encodeAppearance({ accent, font, text }: Appearance): string {
  return `${accent}.${font}.${text}`;
}

/** The cookie is user input: only known ids get through, anything else falls back to the default. */
export function decodeAppearance(value: string | null | undefined): Appearance {
  const [accent, font, text] = (value ?? '').split('.');
  return {
    accent: pick(ACCENTS, accent, DEFAULT_APPEARANCE.accent),
    font: pick(FONTS, font, DEFAULT_APPEARANCE.font),
    text: pick(TEXT_SIZES, text, DEFAULT_APPEARANCE.text),
  };
}

/** Attributes for <html>. Defaults are left out, so an untouched device renders as before. */
export function appearanceAttributes(prefs: Appearance) {
  return {
    'data-accent': prefs.accent === DEFAULT_APPEARANCE.accent ? undefined : prefs.accent,
    'data-font': prefs.font === DEFAULT_APPEARANCE.font ? undefined : prefs.font,
    'data-text': prefs.text === DEFAULT_APPEARANCE.text ? undefined : prefs.text,
  };
}

export function appearanceCookie(prefs: Appearance, secure: boolean): string {
  const cookie = `${APPEARANCE_COOKIE}=${encodeAppearance(prefs)}; Path=/; Max-Age=${MAX_AGE_SECONDS}; SameSite=Lax`;
  return secure ? `${cookie}; Secure` : cookie;
}

/** The stored value inside a `document.cookie` string, or null. */
export function readAppearanceValue(cookies: string): string | null {
  const prefix = `${APPEARANCE_COOKIE}=`;
  const found = cookies.split('; ').find((part) => part.startsWith(prefix));
  return found ? found.slice(prefix.length) : null;
}
