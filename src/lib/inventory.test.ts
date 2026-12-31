import { describe, expect, it } from 'vitest';
import { stepQuantity } from './inventory';

describe('stepQuantity', () => {
  it('moves by one without float noise', () => {
    expect(stepQuantity(0.1, 1)).toBe(1.1);
    expect(stepQuantity(3, -1)).toBe(2);
  });

  it('never goes below zero', () => {
    expect(stepQuantity(0.5, -1)).toBe(0);
  });
});
