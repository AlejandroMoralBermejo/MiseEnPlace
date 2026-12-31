import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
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
} from './appearance';

const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8');

function luminance(hex: string) {
  const [r, g, b] = [1, 3, 5].map((start) => {
    const channel = parseInt(hex.slice(start, start + 2), 16) / 255;
    return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

function contrast(a: string, b: string) {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (light + 0.05) / (dark + 0.05);
}

const token = (name: string) => css.match(new RegExp(`--${name}: (#[0-9a-f]{6});`))![1];

describe('appearance cookie', () => {
  it('round-trips every combination', () => {
    for (const accent of ACCENTS) {
      for (const font of FONTS) {
        for (const text of TEXT_SIZES) {
          const prefs = { accent: accent.id, font: font.id, text: text.id };
          expect(decodeAppearance(encodeAppearance(prefs))).toEqual(prefs);
        }
      }
    }
  });

  it('falls back to the defaults on garbage', () => {
    for (const value of [undefined, null, '', '...', 'x', '"><script>', 'red;}body{display:none', '__proto__.constructor.toString']) {
      expect(decodeAppearance(value)).toEqual(DEFAULT_APPEARANCE);
    }
  });

  it('keeps the valid parts of a partly broken value', () => {
    expect(decodeAppearance('teal.nope.xlarge')).toEqual({ accent: 'teal', font: 'default', text: 'xlarge' });
  });

  it('sets no attribute for the defaults', () => {
    expect(Object.values(appearanceAttributes(DEFAULT_APPEARANCE)).filter(Boolean)).toEqual([]);
  });

  it('writes a long-lived cookie that can be read back', () => {
    const cookie = appearanceCookie({ accent: 'green', font: 'serif', text: 'large' }, true);
    expect(cookie).toBe('mep_prefs=green.serif.large; Path=/; Max-Age=34560000; SameSite=Lax; Secure');
    expect(appearanceCookie(DEFAULT_APPEARANCE, false)).not.toContain('Secure');
    expect(readAppearanceValue('a=1; mep_prefs=green.serif.large; b=2')).toBe('green.serif.large');
    expect(readAppearanceValue('a=1')).toBeNull();
  });
});

describe('accent colours', () => {
  it.each(ACCENTS)('$label keeps text readable', ({ primary, onPrimary, tint }) => {
    for (const ground of [token('ground'), token('surface'), tint, onPrimary]) {
      expect(contrast(primary, ground)).toBeGreaterThanOrEqual(4.5);
    }
  });

  it.each(ACCENTS)('$label matches globals.css', ({ id, primary, onPrimary, tint }) => {
    const selector = id === DEFAULT_APPEARANCE.accent ? ':root' : `html[data-accent="${id}"]`;
    const block = css.slice(css.indexOf(`${selector} {`)).split('}')[0];
    expect(block).toContain(`--primary: ${primary};`);
    expect(block).toContain(`--on-primary: ${onPrimary};`);
    expect(block).toContain(`--tint: ${tint};`);
  });
});

describe('text size', () => {
  // Pixel utilities ignore the root font size unless globals.css restates them in rem.
  it('scales every pixel text class used in the app', () => {
    const files = readdirSync(join(process.cwd(), 'src'), { recursive: true, encoding: 'utf8' }).filter((file) =>
      /(?<!\.test)\.tsx?$/.test(file),
    );
    const classes = new Set(
      files.flatMap((file) => readFileSync(join(process.cwd(), 'src', file), 'utf8').match(/(?:[\w-]+:)*text-\[\d+px\]/g) ?? []),
    );
    for (const name of classes) {
      const selector = name.replace(/[:[\]]/g, '\\$&');
      const rem = Number(name.match(/(\d+)px/)![1]) / 16;
      expect(css, name).toContain(`html[data-text] .${selector} { font-size: ${rem}rem; }`);
    }
  });
});
