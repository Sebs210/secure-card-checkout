import { CurrencyMismatchError, InvalidMoneyError } from './domain.error';
import { Money } from './money';

describe('Money', () => {
  describe('fromCents', () => {
    it('holds the exact integer amount it was given', () => {
      expect(Money.fromCents(150_000).amountInCents).toBe(150_000);
    });

    it('defaults to COP', () => {
      expect(Money.fromCents(1).currency).toBe('COP');
    });

    it('rejects fractional cents', () => {
      expect(() => Money.fromCents(10.5)).toThrow(InvalidMoneyError);
    });

    it('rejects negative amounts', () => {
      expect(() => Money.fromCents(-1)).toThrow(InvalidMoneyError);
    });

    it('rejects amounts beyond the safe integer range', () => {
      expect(() => Money.fromCents(Number.MAX_SAFE_INTEGER + 2)).toThrow(
        InvalidMoneyError,
      );
    });

    it('accepts zero', () => {
      expect(Money.fromCents(0).isZero()).toBe(true);
    });
  });

  describe('arithmetic', () => {
    it('adds without floating point drift', () => {
      // 0.1 + 0.2 in floats is 0.30000000000000004; in cents it is exact.
      const result = Money.fromCents(10).add(Money.fromCents(20));
      expect(result.amountInCents).toBe(30);
    });

    it('subtracts', () => {
      expect(
        Money.fromCents(500).subtract(Money.fromCents(200)).amountInCents,
      ).toBe(300);
    });

    it('refuses to subtract into a negative amount', () => {
      expect(() => Money.fromCents(100).subtract(Money.fromCents(200))).toThrow(
        InvalidMoneyError,
      );
    });

    it('multiplies by a quantity', () => {
      expect(Money.fromCents(1_500).multiply(3).amountInCents).toBe(4_500);
    });

    it('multiplying by zero yields zero', () => {
      expect(Money.fromCents(1_500).multiply(0).isZero()).toBe(true);
    });

    it('rejects fractional multipliers', () => {
      expect(() => Money.fromCents(100).multiply(1.5)).toThrow(
        InvalidMoneyError,
      );
    });

    it('rejects negative multipliers', () => {
      expect(() => Money.fromCents(100).multiply(-1)).toThrow(
        InvalidMoneyError,
      );
    });

    it('is immutable: operations return a new instance', () => {
      const original = Money.fromCents(100);
      const sum = original.add(Money.fromCents(50));
      expect(original.amountInCents).toBe(100);
      expect(sum).not.toBe(original);
    });
  });

  describe('comparison', () => {
    it('considers equal amounts in the same currency equal', () => {
      expect(Money.fromCents(100).equals(Money.fromCents(100))).toBe(true);
    });

    it('considers different amounts unequal', () => {
      expect(Money.fromCents(100).equals(Money.fromCents(101))).toBe(false);
    });

    it('compares magnitudes', () => {
      expect(
        Money.fromCents(100).isGreaterThanOrEqual(Money.fromCents(100)),
      ).toBe(true);
      expect(
        Money.fromCents(99).isGreaterThanOrEqual(Money.fromCents(100)),
      ).toBe(false);
    });
  });

  describe('currency safety', () => {
    // COP is the only currency the type system allows, so a mismatched operand
    // has to be forged to prove the runtime guard is really there.
    const cop = Money.fromCents(100);
    const foreign = { amountInCents: 100, currency: 'EUR' } as unknown as Money;

    it('refuses to add across currencies', () => {
      expect(() => cop.add(foreign)).toThrow(CurrencyMismatchError);
    });

    it('refuses to compare across currencies', () => {
      expect(() => cop.isGreaterThanOrEqual(foreign)).toThrow(
        CurrencyMismatchError,
      );
    });
  });

  it('zero() is the additive identity', () => {
    const amount = Money.fromCents(4_500);
    expect(amount.add(Money.zero()).equals(amount)).toBe(true);
  });
});
