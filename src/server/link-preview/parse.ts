import { decodeEntities, scanTags, type Tag } from './html';
import { shopHints } from './shop-tweaks';

export interface PageMetadata {
  title: string | null;
  price: number | null;
  currency: string | null;
  /** Absolute http(s) URL. */
  image: string | null;
}

// Same limit as the names the app stores.
const MAX_TITLE = 200;
const MAX_PRICE = 10_000_000;

const first = <T>(values: (T | null | undefined)[]): T | null => values.find((value) => value != null) ?? null;

/** Accepts "1.299,99", "1,299.99", "1299.99" and "24,99 €". */
export function parsePrice(value: unknown): number | null {
  if (typeof value === 'number') return toPrice(value);
  if (typeof value !== 'string') return null;
  const match = /(-?)\s*(\d(?:[\d.,]|[ \u00a0\u202f](?=\d{3}))*)/.exec(value);
  if (!match || match[1]) return null;
  const digits = match[2].replace(/[ \u00a0\u202f]/g, '').replace(/[.,]+$/, '');

  const last = Math.max(digits.lastIndexOf('.'), digits.lastIndexOf(','));
  if (last === -1) return toPrice(Number(digits));
  const separator = digits[last];
  const mixed = digits.includes(separator === '.' ? ',' : '.');
  const repeated = digits.indexOf(separator) !== last;
  // "1.299" is a thousand and something; "0.999" and "1299.000" are not.
  const grouping = !mixed && (repeated || /^[1-9]\d{0,2}[.,]\d{3}$/.test(digits));
  if (grouping) return toPrice(Number(digits.replace(/[.,]/g, '')));
  return toPrice(Number(`${digits.slice(0, last).replace(/[.,]/g, '')}.${digits.slice(last + 1)}`));
}

function toPrice(value: number): number | null {
  const rounded = Math.round(value * 100) / 100;
  return Number.isFinite(rounded) && rounded > 0 && rounded <= MAX_PRICE ? rounded : null;
}

function parseCurrency(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const code = value.trim().toUpperCase();
  return /^[A-Z]{3}$/.test(code) ? code : null;
}

function currencyFromSymbol(text: string): string | null {
  if (text.includes('€')) return 'EUR';
  if (text.includes('£')) return 'GBP';
  return text.includes('$') ? 'USD' : null;
}

function cleanText(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  // Control characters go too: Postgres rejects NUL.
  const text = value.replace(/[\s\p{Cc}]+/gu, ' ').trim();
  return text || null;
}

type Node = Record<string, unknown>;
const isNode = (value: unknown): value is Node => typeof value === 'object' && value !== null && !Array.isArray(value);
const list = (value: unknown): unknown[] => (Array.isArray(value) ? value : value == null ? [] : [value]);

function parseJson(text: string): unknown {
  try {
    // Shops often leave raw line breaks inside strings, which JSON forbids.
    return JSON.parse(text.replace(/\p{Cc}+/gu, ' '));
  } catch {
    return undefined;
  }
}

/** Every Product node, wherever it sits: top level, array, @graph or mainEntity. */
function findProducts(value: unknown, found: Node[] = [], depth = 0): Node[] {
  if (depth > 6) return found;
  if (Array.isArray(value)) {
    for (const entry of value) findProducts(entry, found, depth + 1);
  } else if (isNode(value)) {
    if (list(value['@type']).some((type) => typeof type === 'string' && /(^|[/:])(Product|ProductGroup)$/.test(type))) {
      found.push(value);
    }
    for (const key of ['@graph', 'mainEntity', 'hasVariant']) findProducts(value[key], found, depth + 1);
  }
  return found;
}

function offerPrice(offers: unknown, depth = 0): { price: number; currency: string | null } | null {
  if (depth > 3) return null;
  for (const offer of list(offers)) {
    if (!isNode(offer)) continue;
    const specs = list(offer.priceSpecification).filter(isNode);
    const price = first([offer.price, offer.lowPrice, ...specs.map((spec) => spec.price)].map(parsePrice));
    if (price !== null) {
      return { price, currency: first([offer.priceCurrency, ...specs.map((s) => s.priceCurrency)].map(parseCurrency)) };
    }
    const nested = offerPrice(offer.offers, depth + 1);
    if (nested) return nested;
  }
  return null;
}

function imageUrls(image: unknown): unknown[] {
  return list(image).map((entry) => (isNode(entry) ? (entry.url ?? entry.contentUrl) : entry));
}

function absoluteUrl(value: unknown, base: string): string | null {
  if (typeof value !== 'string' || !value.trim() || !URL.canParse(value.trim(), base)) return null;
  const url = new URL(value.trim(), base);
  return url.protocol === 'http:' || url.protocol === 'https:' ? url.href : null;
}

const brandKey = (text: string) =>
  text
    .normalize('NFD')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');

/** Drops a trailing "| Shop" or Amazon's ": Amazon.es: Category". Null when only the shop is left. */
function withoutShopName(title: string, pageUrl: string, siteName: string | null): string | null {
  const labels = new URL(pageUrl).hostname.replace(/\.$/, '').split('.');
  // "www.pccomponentes.com" -> "pccomponentes"; "www.amazon.co.uk" -> "amazon".
  const domain = labels.at(labels.length > 2 && labels.at(-2)!.length <= 3 ? -3 : -2) ?? '';
  const brands = new Set(
    [domain, siteName ?? ''].map(brandKey).filter(Boolean).flatMap((brand) => [brand, `${brand}es`, `${brand}com`])
  );

  let text = title;
  if (domain === 'amazon') {
    text = text.replace(/^Amazon(\.[a-z]{2,3})+\s*:\s*/i, '').replace(/\s*:\s*Amazon(\.[a-z]{2,3})+\b.*$/i, '');
  }
  const parts = text.split(/(\s+[|·–—-]\s+)/);
  while (parts.length > 2 && brands.has(brandKey(parts.at(-1)!))) parts.splice(-2);
  text = parts.join('').trim();
  return brands.has(brandKey(text)) ? null : text || null;
}

function truncate(text: string): string {
  // Never leave half a surrogate pair behind.
  return text.slice(0, MAX_TITLE).replace(/[\ud800-\udbff]$/, '').trim();
}

/** True for the captcha and "checking your browser" pages some shops answer robots with. */
function isBotWall(tags: Tag[]): boolean {
  return tags.some(
    (tag) =>
      (tag.name === 'form' && tag.attrs.action?.includes('validateCaptcha')) ||
      (tag.name === 'title' &&
        /^\s*(robot check|just a moment|attention required|access denied|pardon our interruption)/i.test(tag.text))
  );
}

export function parsePage(html: string, pageUrl: string): PageMetadata {
  const tags = scanTags(html);
  if (isBotWall(tags)) return { title: null, price: null, currency: null, image: null };

  const metas = new Map<string, string>();
  const itemprops = new Map<string, string>();
  for (const { name, attrs } of tags) {
    const content = attrs.content?.trim();
    if (!content) continue;
    const key = (attrs.property ?? attrs.name)?.toLowerCase();
    if (name === 'meta' && key && !metas.has(key)) metas.set(key, content);
    const prop = attrs.itemprop?.toLowerCase();
    if (prop && !itemprops.has(prop)) itemprops.set(prop, content);
  }
  const meta = (key: string) => metas.get(key);

  const products = tags
    .filter((tag) => tag.name === 'script' && tag.attrs.type?.trim().toLowerCase() === 'application/ld+json')
    .flatMap((tag) => findProducts(parseJson(tag.text)));
  const hints = shopHints(pageUrl, tags);

  // The <title> of the document, not the one of an inline SVG icon (those come later).
  const documentTitle = tags.find((tag) => tag.name === 'title')?.text;
  const siteName = cleanText(meta('og:site_name'));
  const title = first(
    [
      meta('og:title'),
      meta('twitter:title'),
      // JSON-LD is JSON, but some shops HTML-encode inside it.
      ...products.map((p) => (typeof p.name === 'string' ? decodeEntities(p.name) : null)),
      hints.title,
      documentTitle && decodeEntities(documentTitle),
    ].map((candidate) => {
      const text = cleanText(candidate);
      return text && withoutShopName(text, pageUrl, siteName);
    })
  );

  const offer = first(products.map((product) => offerPrice(product.offers)));
  const metaPrice = first([meta('product:price:amount'), meta('og:price:amount'), itemprops.get('price')].map(parsePrice));
  const hintPrice = parsePrice(hints.price);
  const price = offer?.price ?? metaPrice ?? hintPrice;
  const currency =
    price === null
      ? null
      : (offer?.currency ??
        first(
          [meta('product:price:currency'), meta('og:price:currency'), itemprops.get('pricecurrency')].map(parseCurrency)
        ) ??
        currencyFromSymbol(hints.price ?? ''));

  const image = first(
    [
      meta('og:image:secure_url'),
      meta('og:image'),
      meta('og:image:url'),
      meta('twitter:image'),
      meta('twitter:image:src'),
      ...products.flatMap((product) => imageUrls(product.image)),
      hints.image,
    ].map((candidate) => absoluteUrl(candidate, pageUrl))
  );

  return { title: title === null ? null : truncate(title), price, currency, image };
}

/** Bytes to text with the charset the server or the page declares; UTF-8 otherwise. */
export function decodeHtml(bytes: Uint8Array, contentType: string): string {
  const declared =
    /charset\s*=\s*"?([\w-]+)/i.exec(contentType)?.[1] ??
    /<meta[^>]{0,200}?charset\s*=\s*["']?([\w-]+)/i.exec(Buffer.from(bytes.subarray(0, 4096)).toString('latin1'))?.[1];
  try {
    return new TextDecoder(declared ?? 'utf-8').decode(bytes);
  } catch {
    return new TextDecoder().decode(bytes);
  }
}
