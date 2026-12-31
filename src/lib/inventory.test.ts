import { describe, expect, it } from 'vitest';
import { isLow, isPendingInList, lowStock, stepQuantity } from './inventory';

describe('stepQuantity', () => {
  it('moves by one without float noise', () => {
    expect(stepQuantity(0.1, 1)).toBe(1.1);
    expect(stepQuantity(3, -1)).toBe(2);
  });

  it('never goes below zero', () => {
    expect(stepQuantity(0.5, -1)).toBe(0);
  });
});

describe('isLow', () => {
  it('is true at or below the minimum', () => {
    expect(isLow({ quantity: 1, min_quantity: 1 })).toBe(true);
    expect(isLow({ quantity: 0.5, min_quantity: 1 })).toBe(true);
    expect(isLow({ quantity: 1.1, min_quantity: 1 })).toBe(false);
    expect(isLow({ quantity: 0, min_quantity: 0 })).toBe(true);
  });

  it('never warns without a minimum', () => {
    expect(isLow({ quantity: 0, min_quantity: null })).toBe(false);
  });
});

describe('lowStock', () => {
  it('keeps only the items running low', () => {
    const items = [
      { quantity: 1, min_quantity: 2 },
      { quantity: 3, min_quantity: 2 },
      { quantity: 0, min_quantity: null },
    ];
    expect(lowStock(items)).toEqual([items[0]]);
  });
});

describe('isPendingInList', () => {
  const list = [
    { ingredient_name: 'Aceite  de Oliva ', purchased: false },
    { ingredient_name: 'Arroz', purchased: true },
  ];

  it('ignores case and extra spaces', () => {
    expect(isPendingInList('aceite de oliva', list)).toBe(true);
    expect(isPendingInList('Aceite', list)).toBe(false);
  });

  it('ignores what was already bought', () => {
    expect(isPendingInList('Arroz', list)).toBe(false);
  });
});
