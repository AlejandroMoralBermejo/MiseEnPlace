import { describe, expect, it } from 'vitest';
import { wishCreateSchema } from '../server/http/schemas';
import { daysLeft, fillFromPreview, formatPrice, occasionDate, parsePrice, splitOccasions, webUrl } from './gifts';

describe('links', () => {
  it('accepts only web links', () => {
    expect(webUrl(' https://example.com/a ')).toBe('https://example.com/a');
    expect(webUrl('HTTP://example.com')).toBe('http://example.com/');
    for (const bad of ['javascript:alert(1)', ' JavaScript:alert(1)', 'data:text/html,x', 'example.com', '//a', '']) {
      expect(webUrl(bad)).toBeNull();
    }
  });

  it('are enforced by the request schema', () => {
    const body = { kind: 'wanted', name: 'x', description: '', price: null };
    expect(wishCreateSchema.safeParse({ ...body, url: 'javascript:alert(1)' }).success).toBe(false);
    expect(wishCreateSchema.parse({ ...body, url: 'https://example.com' }).url).toBe('https://example.com/');
    expect(wishCreateSchema.parse({ ...body, url: null }).url).toBeNull();
  });
});

describe('prices', () => {
  it('formats in Spanish', () => {
    expect(formatPrice(25).replace(/\s/g, ' ')).toBe('aprox. 25 €');
    expect(formatPrice(12.5).replace(/\s/g, ' ')).toBe('aprox. 12,50 €');
  });

  it('reads what people type', () => {
    expect(parsePrice('')).toBeNull();
    expect(parsePrice('25 €')).toBe(25);
    expect(parsePrice('12,5')).toBe(12.5);
    expect(parsePrice('12.5')).toBe(12.5);
    expect(parsePrice('1.200')).toBe(1200);
    expect(parsePrice('1.200,50')).toBe(1200.5);
    for (const bad of ['abc', '-3', '1,2,3', '2000000']) expect(parsePrice(bad)).toBeUndefined();
  });
});

describe('occasions', () => {
  it('puts upcoming first and past latest first', () => {
    const of = (name: string, date: string | null) => ({ name, date });
    const { upcoming, past } = splitOccasions(
      [of('a', null), of('b', '2030-05-01'), of('c', '2030-01-01'), of('d', '2029-01-01'), of('e', '2029-06-01')],
      '2030-01-01'
    );
    expect(upcoming.map((o) => o.name)).toEqual(['c', 'b', 'a']);
    expect(past.map((o) => o.name)).toEqual(['e', 'd']);
  });

  it('describes dates', () => {
    expect(occasionDate('2030-01-06', '2030-01-01')).toBe('6 de enero');
    expect(occasionDate('2031-01-06', '2030-12-31')).toBe('6 de enero de 2031');
    expect(daysLeft('2030-01-06', '2030-01-01')).toBe('Faltan 5 días');
    expect(daysLeft('2030-01-01', '2030-01-01')).toBe('Es hoy');
    expect(daysLeft('2029-12-31', '2030-01-01')).toBeNull();
  });
});

describe('link pre-fill', () => {
  const preview = { title: 'Taza', price: 9.5, currency: 'EUR', photo_id: 'p' };

  it('only fills what is empty', () => {
    expect(fillFromPreview({ name: '', price: '', hasPhoto: false }, preview)).toEqual({
      name: 'Taza',
      price: '9,5',
      photo_id: 'p',
    });
    expect(fillFromPreview({ name: 'Mía', price: '3', hasPhoto: true }, preview)).toEqual({
      name: undefined,
      price: undefined,
      photo_id: undefined,
    });
  });

  it('ignores prices in other currencies', () => {
    expect(fillFromPreview({ name: '', price: '', hasPhoto: false }, { ...preview, currency: 'USD' }).price).toBeUndefined();
  });
});
