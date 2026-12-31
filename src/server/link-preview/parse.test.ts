import { describe, expect, it } from 'vitest';
import { decodeEntities, scanTags } from './html';
import { decodeHtml, parsePage, parsePrice } from './parse';

const URL_ = 'https://www.tienda.example/p/1';
const page = (head: string, body = '') => `<!DOCTYPE html><html><head>${head}</head><body>${body}</body></html>`;
const ld = (data: unknown) => `<script type="application/ld+json">${JSON.stringify(data)}</script>`;
const product = (extra: object) => ({ '@type': 'Product', name: 'Sartén', ...extra });
const parse = (head: string, body = '', url = URL_) => parsePage(page(head, body), url);

describe('parsePrice', () => {
  it.each([
    ['1.299,99', 1299.99],
    ['1,299.99', 1299.99],
    ['1299.99', 1299.99],
    ['1299,99', 1299.99],
    ['24,99 €', 24.99],
    ['€ 24.9', 24.9],
    ['1.299', 1299],
    ['1.299.000', 1_299_000],
    ['1 299,95 €', 1299.95],
    ['1\u00a0299,95', 1299.95],
    ['1299.000', 1299],
    ['0.999', 1],
    ['12,-', 12],
    ['desde 5 €', 5],
    [19.999, 20],
  ])('reads %j', (input, expected) => expect(parsePrice(input)).toBe(expected));

  it.each(['', 'gratis', '-5', '0', '0,00', 1e9, NaN, null, undefined, {}])('rejects %j', (input) =>
    expect(parsePrice(input)).toBeNull()
  );
});

describe('text decoding', () => {
  it('decodes entities once', () => {
    expect(decodeEntities('Caf&eacute; &amp; t&#233; &#x20AC; &amp;lt; &unknown; &#1114112;')).toBe(
      'Café & té € &lt; &unknown; &#1114112;'
    );
  });

  it('honours the declared charset', () => {
    const latin1 = Buffer.from('<title>Ca\xf1a</title>', 'latin1');
    expect(decodeHtml(latin1, 'text/html; charset=ISO-8859-1')).toContain('Caña');
    const declared = Buffer.from('<meta charset="iso-8859-1"><title>Ca\xf1a</title>', 'latin1');
    expect(decodeHtml(declared, 'text/html')).toContain('Caña');
    expect(decodeHtml(Buffer.from('Caña'), 'text/html; charset=nonsense')).toBe('Caña');
  });
});

describe('scanTags', () => {
  it('reads attributes in any order and quoting, ignoring comments and scripts', () => {
    const tags = scanTags(
      `<!-- <meta property="og:title" content="no"> --><script>var a = '<meta content="no">';</script>` +
        `<META content='a > "b"' property=og:title /><br>`
    );
    expect(tags.map((tag) => tag.name)).toEqual(['script', 'meta', 'br']);
    expect(tags[1].attrs).toEqual({ content: 'a > "b"', property: 'og:title' });
  });

  it.each(['<meta ', '<a b="', "<a b='", '<a b =   ', '<!--', '<script>', '<'])(
    'stays linear on a page full of %j',
    (fragment) => {
      const start = performance.now();
      scanTags(fragment.repeat(Math.ceil(1_500_000 / fragment.length)));
      expect(performance.now() - start).toBeLessThan(3000);
    }
  );
});

describe('parsePage', () => {
  it('reads Open Graph', () => {
    const head = `
      <title>Otra cosa</title>
      <meta content="  Sartén   antiadherente &amp; tapa " property="og:title">
      <meta property='og:image' content='/img/sarten.jpg'>
      <meta property="product:price:amount" content="1.299,99">
      <meta property="product:price:currency" content="eur">`;
    expect(parse(head)).toEqual({
      title: 'Sartén antiadherente & tapa',
      price: 1299.99,
      currency: 'EUR',
      image: 'https://www.tienda.example/img/sarten.jpg',
    });
  });

  it.each([
    ['an offers object', product({ offers: { price: '29.95', priceCurrency: 'EUR' } })],
    ['an offers array', product({ offers: [{ price: 0 }, { price: 29.95, priceCurrency: 'EUR' }] })],
    ['an aggregate offer', product({ offers: { '@type': 'AggregateOffer', lowPrice: '29,95', priceCurrency: 'EUR' } })],
    ['a price specification', product({ offers: { priceSpecification: { price: 29.95, priceCurrency: 'EUR' } } })],
    ['a top-level array', [{ '@type': 'BreadcrumbList' }, product({ offers: { price: 29.95, priceCurrency: 'EUR' } })]],
    ['@graph', { '@graph': [product({ offers: { price: 29.95, priceCurrency: 'EUR' } })] }],
  ])('reads JSON-LD with %s', (_label, data) => {
    expect(parse(ld(data))).toEqual({ title: 'Sartén', price: 29.95, currency: 'EUR', image: null });
  });

  it.each([
    ['a string', 'https://cdn.example/a.jpg'],
    ['an array', ['https://cdn.example/a.jpg', 'https://cdn.example/b.jpg']],
    ['an object', { '@type': 'ImageObject', url: '//cdn.example/a.jpg' }],
  ])('reads a JSON-LD image given as %s', (_label, image) => {
    expect(parse(ld(product({ image }))).image).toBe('https://cdn.example/a.jpg');
  });

  it('survives broken JSON-LD and raw line breaks inside it', () => {
    const head = `<script type="application/ld+json">{oops</script>
      <script type="application/ld+json">{"@type":"Product","name":"Olla
      exprés"}</script>`;
    expect(parse(head).title).toBe('Olla exprés');
  });

  it('follows the order of title sources', () => {
    const meta = '<meta name="twitter:title" content="Twitter">';
    expect(parse(`<meta property="og:title" content="OG">${meta}`).title).toBe('OG');
    expect(parse(`${meta}${ld(product({}))}<title>T</title>`).title).toBe('Twitter');
    expect(parse(`<title>T</title>${ld(product({}))}`).title).toBe('Sartén');
    expect(parse('<title>\n Solo el t&iacute;tulo \u0000</title>').title).toBe('Solo el título');
    expect(parse('<title> </title>').title).toBeNull();
  });

  it('prefers the secure image, falls back to Twitter and ignores other schemes', () => {
    const meta = (property: string, content: string) => `<meta property="${property}" content="${content}">`;
    expect(parse(meta('og:image', 'http://a.example/1') + meta('og:image:secure_url', 'https://a.example/2')).image).toBe(
      'https://a.example/2'
    );
    expect(parse(meta('og:image', 'data:image/png;base64,AAAA') + meta('twitter:image', 'b.png')).image).toBe(
      'https://www.tienda.example/p/b.png'
    );
  });

  it('reads microdata prices', () => {
    const body = '<span itemprop="priceCurrency" content="EUR"></span><span content="49.90" itemprop="price">49,90</span>';
    expect(parse('', body)).toMatchObject({ price: 49.9, currency: 'EUR' });
  });

  it('gives no currency without a price', () => {
    expect(parse('<meta property="og:price:currency" content="EUR">')).toMatchObject({ price: null, currency: null });
  });

  it.each([
    ['https://www.mediamarkt.es/p', 'Tostadora X | MediaMarkt', 'Tostadora X'],
    ['https://www.elcorteingles.es/p', 'Tostadora X · El Corte Inglés', 'Tostadora X'],
    ['https://www.pccomponentes.com/p', 'Tostadora X - PcComponentes.com', 'Tostadora X'],
    ['https://www.amazon.es/dp/1', 'Tostadora X : Amazon.es: Hogar y cocina', 'Tostadora X'],
    ['https://www.amazon.es/dp/1', 'Amazon.es: Tostadora X', 'Tostadora X'],
    ['https://www.tienda.example/p', 'Tostadora X - 2 ranuras', 'Tostadora X - 2 ranuras'],
    ['https://www.amazon.es/', 'Amazon.es', null],
  ])('trims the shop name on %s: %s', (url, raw, expected) => {
    expect(parse(`<title>${raw}</title>`, '', url).title).toBe(expected);
  });

  it('cuts a very long title without splitting a character', () => {
    const title = parse(`<title>${'a'.repeat(199)}😀 más</title>`).title!;
    expect(title).toBe('a'.repeat(199));
  });

  const amazonBody = `
    <span id="productTitle" class="a-size-large">  Cafetera italiana 6 tazas </span>
    <span class="a-price"><span class="a-offscreen">999,00€</span></span>
    <img id="landingImage" src="small.jpg" data-old-hires="https://m.media-amazon.com/images/I/big.jpg">
    <div id="corePriceDisplay_desktop_feature_div">
      <span class="a-price priceToPay"><span class="a-offscreen">24,99€</span></span>
    </div>`;

  it('fills in what Amazon does not publish', () => {
    expect(parse('<title>Amazon.es</title>', amazonBody, 'https://www.amazon.es/dp/B0')).toEqual({
      title: 'Cafetera italiana 6 tazas',
      price: 24.99,
      currency: 'EUR',
      image: 'https://m.media-amazon.com/images/I/big.jpg',
    });
  });

  it('applies the Amazon tweak to Amazon only', () => {
    expect(parse('', amazonBody, 'https://amazon.evil.example/').price).toBeNull();
  });

  it.each([
    '<title>Amazon.es</title><form action="/errors/validateCaptcha"></form>',
    '<title>Robot Check</title>',
    '<title>Just a moment...</title><meta property="og:image" content="/logo.png">',
  ])('reads nothing from a bot wall', (html) => {
    expect(parsePage(html, 'https://www.amazon.es/dp/B0')).toEqual({
      title: null,
      price: null,
      currency: null,
      image: null,
    });
  });
});
