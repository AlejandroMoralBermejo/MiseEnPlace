// One tap of the stepper. Rounded so 0.1 + 1 does not show as 1.1000000000000001.
export function stepQuantity(quantity: number, delta: 1 | -1): number {
  return Math.max(0, Math.round((quantity + delta) * 1000) / 1000);
}
