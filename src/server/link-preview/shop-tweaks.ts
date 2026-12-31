import { decodeEntities, type Tag } from './html';

// The only per-shop knowledge. Each entry fills in what a shop does not publish as standard
// metadata; everything else is generic.

export interface ShopHints {
  title?: string;
  price?: string;
  image?: string;
}

/** Amazon publishes neither Open Graph nor JSON-LD on product pages. */
function amazon(tags: Tag[]): ShopHints {
  const byId = (id: string) => tags.find((tag) => tag.attrs.id === id);
  // Only inside the main price block: the page is full of other products' prices.
  const block = tags.findIndex((tag) => tag.attrs.id?.startsWith('corePrice'));
  const price =
    block === -1
      ? undefined
      : tags.slice(block, block + 60).find((tag) => tag.attrs.class?.split(/\s+/).includes('a-offscreen') && tag.text.trim());
  const image = byId('landingImage')?.attrs;
  return {
    title: decodeEntities(byId('productTitle')?.text ?? ''),
    price: price && decodeEntities(price.text),
    image: image?.['data-old-hires'] || image?.src,
  };
}

export function shopHints(url: string, tags: Tag[]): ShopHints {
  return /(^|\.)amazon\.[a-z]{2,3}(\.[a-z]{2})?$/.test(new URL(url).hostname) ? amazon(tags) : {};
}
