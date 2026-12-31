// Pure gift logic shared by the server and the screens. Dates are "YYYY-MM-DD" keys.
import type { GiftOccasion } from '../types';
import { MONTH_NAMES } from './dates';

export const WISH_KINDS = ['wanted', 'avoid'] as const;
export type WishKind = (typeof WISH_KINDS)[number];

export const OCCASION_KINDS = ['general', 'birthday', 'secret_santa'] as const;
export type OccasionKind = (typeof OCCASION_KINDS)[number];

export const OCCASION_KIND_LABELS: Record<OccasionKind, string> = {
  general: 'Todos a todos',
  birthday: 'Para una persona',
  secret_santa: 'Amigo invisible',
};

export const MIN_PARTICIPANTS = 3;
export const MAX_PRICE = 1_000_000;
export const MAX_WISH_NAME = 200;

/** Only web links: anything else, `javascript:` included, is null. */
export function webUrl(value: string): string | null {
  const text = value.trim();
  if (!URL.canParse(text)) return null;
  const url = new URL(text);
  return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
}

/** "aprox. 25 €" */
export function formatPrice(price: number): string {
  const amount = price.toLocaleString('es-ES', {
    style: 'currency',
    currency: 'EUR',
    minimumFractionDigits: Number.isInteger(price) ? 0 : 2,
    maximumFractionDigits: 2,
  });
  return `aprox. ${amount}`;
}

/** What someone types in the price field. Null means no price; undefined means it is not a price. */
export function parsePrice(text: string): number | null | undefined {
  let value = text.replace(/[€\s]/g, '');
  if (!value) return null;
  // Spanish writing: a comma for decimals, dots for thousands.
  if (value.includes(',')) value = value.replace(/\./g, '').replace(',', '.');
  else if (/^\d{1,3}(\.\d{3})+$/.test(value)) value = value.replace(/\./g, '');
  if (!/^\d+(\.\d+)?$/.test(value)) return undefined;
  const price = Math.round(Number(value) * 100) / 100;
  return price <= MAX_PRICE ? price : undefined;
}

/** Upcoming first (the soonest at the top, undated after the dated ones), then past, latest first. */
export function splitOccasions<T extends Pick<GiftOccasion, 'date' | 'name'>>(occasions: T[], today: string) {
  const upcoming = occasions
    .filter((o) => o.date === null || o.date >= today)
    .sort((a, b) => (a.date ?? '9999').localeCompare(b.date ?? '9999') || a.name.localeCompare(b.name, 'es'));
  const past = occasions
    .filter((o) => o.date !== null && o.date < today)
    .sort((a, b) => b.date!.localeCompare(a.date!) || a.name.localeCompare(b.name, 'es'));
  return { upcoming, past };
}

/** "6 de enero", with the year when it is not this one. */
export function occasionDate(date: string, today: string): string {
  const [year, month, day] = date.split('-').map(Number);
  const suffix = date.slice(0, 4) === today.slice(0, 4) ? '' : ` de ${year}`;
  return `${day} de ${MONTH_NAMES[month - 1].toLowerCase()}${suffix}`;
}

export function daysLeft(date: string, today: string): string | null {
  const days = Math.round((Date.parse(`${date}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / 86_400_000);
  if (days < 0) return null;
  if (days === 0) return 'Es hoy';
  return days === 1 ? 'Falta 1 día' : `Faltan ${days} días`;
}

export const countWishes = (count: number) =>
  count === 0 ? 'Aún no tiene deseos' : count === 1 ? '1 deseo' : `${count} deseos`;

export const countTaken = (taken: number) =>
  taken === 0 ? 'ninguno elegido' : taken === 1 ? '1 ya elegido' : `${taken} ya elegidos`;

export interface LinkFields {
  name: string;
  price: string;
  hasPhoto: boolean;
}

/** What a link preview may add to the form: only fields still empty, and only prices in euros. */
export function fillFromPreview(
  fields: LinkFields,
  preview: { title: string | null; price: number | null; currency: string | null; photo_id: string | null }
) {
  const title = preview.title?.replace(/\0/g, '').trim().slice(0, MAX_WISH_NAME);
  const inEuros = preview.currency === null || preview.currency.toUpperCase() === 'EUR';
  const priceOk = preview.price !== null && inEuros && preview.price >= 0 && preview.price <= MAX_PRICE;
  return {
    name: !fields.name.trim() && title ? title : undefined,
    price: !fields.price.trim() && priceOk ? String(Math.round(preview.price! * 100) / 100).replace('.', ',') : undefined,
    photo_id: !fields.hasPhoto && preview.photo_id ? preview.photo_id : undefined,
  };
}
