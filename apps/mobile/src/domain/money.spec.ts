import { centsToUnits, formatCop } from './money';

describe('centsToUnits', () => {
  it('divides by one hundred', () => {
    expect(centsToUnits(4_299_000)).toBe(42_990);
  });
});

describe('formatCop', () => {
  // Colombians write $ 42.990 — dot as thousands separator, no decimals.
  it('groups thousands with dots', () => {
    expect(formatCop(4_299_000)).toBe('$ 42.990');
  });

  it('groups millions', () => {
    // The 4K monitor in the seed catalog: 189.990.000 cents = 1.899.900 COP.
    expect(formatCop(189_990_000)).toBe('$ 1.899.900');
  });

  it.each([
    [0, '$ 0'],
    [100, '$ 1'],
    [99_900, '$ 999'],
    [100_000, '$ 1.000'],
    [100_000_000, '$ 1.000.000'],
  ])('formats %i cents as %s', (cents, expected) => {
    expect(formatCop(cents)).toBe(expected);
  });

  it('rounds the sub-peso remainder rather than showing centavos', () => {
    expect(formatCop(150)).toBe('$ 2');
    expect(formatCop(149)).toBe('$ 1');
  });

  it('keeps the sign in front of the currency symbol', () => {
    expect(formatCop(-4_299_000)).toBe('-$ 42.990');
  });

  // Hermes ships without full ICU on Android, so Intl either throws or silently
  // formats as en-US. Nothing here may depend on it.
  it('does not rely on Intl', () => {
    const original = globalThis.Intl;
    // @ts-expect-error deliberately removing Intl to prove independence
    delete globalThis.Intl;
    try {
      expect(formatCop(4_299_000)).toBe('$ 42.990');
    } finally {
      globalThis.Intl = original;
    }
  });
});
