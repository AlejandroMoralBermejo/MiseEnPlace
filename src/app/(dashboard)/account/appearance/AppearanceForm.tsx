'use client';

import { useSyncExternalStore } from 'react';
import Link from 'next/link';
import { CheckIcon, ChevronLeftIcon } from '@/components/Icons';
import { TopBar } from '@/components/Shell';
import { cardClass, iconButtonClass, pillClass, secondaryButtonClass } from '@/components/ui';
import {
  ACCENTS,
  appearanceAttributes,
  appearanceCookie,
  decodeAppearance,
  DEFAULT_APPEARANCE,
  encodeAppearance,
  FONTS,
  readAppearanceValue,
  TEXT_SIZES,
  type Appearance,
} from '@/lib/appearance';

const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Stores the choice and applies it to the page right away. */
function saveAppearance(prefs: Appearance) {
  document.cookie = appearanceCookie(prefs, process.env.NODE_ENV === 'production');
  for (const [name, value] of Object.entries(appearanceAttributes(prefs))) {
    if (value) document.documentElement.setAttribute(name, value);
    else document.documentElement.removeAttribute(name);
  }
  listeners.forEach((listener) => listener());
}

const headingClass = 'font-display text-lg font-bold';

export function AppearanceForm({ initialValue }: { initialValue: string | null }) {
  // The cookie is read on every render, so a cached page never shows a stale choice.
  const value = useSyncExternalStore(
    subscribe,
    () => readAppearanceValue(document.cookie),
    () => initialValue,
  );
  const prefs = decodeAppearance(value);
  const choose = (change: Partial<Appearance>) => saveAppearance({ ...prefs, ...change });
  const isDefault = encodeAppearance(prefs) === encodeAppearance(DEFAULT_APPEARANCE);

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar
        title="Apariencia"
        leading={
          <Link href="/account" aria-label="Volver" className={iconButtonClass}>
            <ChevronLeftIcon />
          </Link>
        }
      />

      <div className="flex w-full flex-col gap-5 px-4 pb-[calc(1.25rem_+_env(safe-area-inset-bottom))] pt-1 md:grid md:grid-cols-2 md:items-start lg:max-w-3xl lg:px-7 lg:pt-4">
        <p className="text-sm text-muted md:col-span-2">Los cambios se aplican al momento y solo en este dispositivo.</p>

        <div aria-hidden="true" className={`${cardClass} flex flex-col gap-2 p-4 md:col-span-2`}>
          <p className={headingClass}>Así se ve</p>
          <p>Lentejas para cenar y comprar pan.</p>
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-primary px-5 py-2 font-bold text-on-primary">Guardar</span>
            <span className="rounded-full border border-primary bg-tint px-4 py-2 font-semibold text-primary">Elegido</span>
          </div>
        </div>

        <section aria-labelledby="appearance-accent" className="flex flex-col gap-2.5 md:col-span-2">
          <h2 id="appearance-accent" className={headingClass}>Color</h2>
          <div className="grid grid-cols-2 gap-2 md:grid-cols-[repeat(auto-fill,minmax(10rem,1fr))]">
            {ACCENTS.map((accent) => (
              <button
                key={accent.id}
                type="button"
                onClick={() => choose({ accent: accent.id })}
                aria-pressed={prefs.accent === accent.id}
                className={`flex min-w-0 items-center gap-2.5 text-left ${pillClass(prefs.accent === accent.id)} px-2!`}
              >
                <span
                  className="flex h-7 w-7 flex-none items-center justify-center rounded-full"
                  style={{ backgroundColor: accent.primary, color: accent.onPrimary }}
                >
                  {prefs.accent === accent.id && <CheckIcon />}
                </span>
                <span className="min-w-0 break-words">{accent.label}</span>
              </button>
            ))}
          </div>
        </section>

        <section aria-labelledby="appearance-font" className="flex flex-col gap-2.5">
          <h2 id="appearance-font" className={headingClass}>Letra</h2>
          <div className="flex flex-col gap-2">
            {FONTS.map((font) => (
              <button
                key={font.id}
                type="button"
                onClick={() => choose({ font: font.id })}
                aria-pressed={prefs.font === font.id}
                className={`min-h-14 rounded-2xl border px-4 py-2 text-left ${
                  prefs.font === font.id ? 'border-primary bg-tint text-primary' : 'border-line bg-surface'
                }`}
              >
                <span className="block text-lg font-semibold" style={{ fontFamily: font.sample }}>{font.label}</span>
                <span className="block text-sm text-muted">{font.hint}</span>
              </button>
            ))}
          </div>
        </section>

        <section aria-labelledby="appearance-text" className="flex flex-col gap-2.5">
          <h2 id="appearance-text" className={headingClass}>Tamaño del texto</h2>
          <div className="grid grid-cols-2 gap-2">
            {TEXT_SIZES.map((size) => (
              <button
                key={size.id}
                type="button"
                onClick={() => choose({ text: size.id })}
                aria-pressed={prefs.text === size.id}
                className={pillClass(prefs.text === size.id)}
              >
                {size.label}
              </button>
            ))}
          </div>
        </section>

        <button type="button" onClick={() => saveAppearance(DEFAULT_APPEARANCE)} disabled={isDefault} className={`${secondaryButtonClass} md:col-span-2 md:justify-self-start md:px-10`}>
          Restablecer
        </button>
      </div>
    </div>
  );
}
