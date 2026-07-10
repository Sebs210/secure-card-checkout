import { CurrencyMismatchError, InvalidMoneyError } from './domain.error';

export type Currency = 'COP';

/**
 * Monetary amount held as an integer number of cents.
 *
 * Floating point is never used: `0.1 + 0.2 !== 0.3` would silently corrupt the
 * integrity signature sent to the payment gateway, which hashes the exact
 * `amount_in_cents` string.
 */
export class Money {
  private constructor(
    readonly amountInCents: number,
    readonly currency: Currency,
  ) {}

  static fromCents(amountInCents: number, currency: Currency = 'COP'): Money {
    if (!Number.isInteger(amountInCents)) {
      throw new InvalidMoneyError(
        `Amount must be an integer number of cents, got ${amountInCents}`,
      );
    }
    if (amountInCents < 0) {
      throw new InvalidMoneyError(
        `Amount must not be negative, got ${amountInCents}`,
      );
    }
    if (!Number.isSafeInteger(amountInCents)) {
      throw new InvalidMoneyError(`Amount exceeds the safe integer range`);
    }
    return new Money(amountInCents, currency);
  }

  static zero(currency: Currency = 'COP'): Money {
    return new Money(0, currency);
  }

  add(other: Money): Money {
    this.assertSameCurrency(other);
    return Money.fromCents(
      this.amountInCents + other.amountInCents,
      this.currency,
    );
  }

  subtract(other: Money): Money {
    this.assertSameCurrency(other);
    return Money.fromCents(
      this.amountInCents - other.amountInCents,
      this.currency,
    );
  }

  multiply(factor: number): Money {
    if (!Number.isInteger(factor) || factor < 0) {
      throw new InvalidMoneyError(
        `Multiplier must be a non-negative integer, got ${factor}`,
      );
    }
    return Money.fromCents(this.amountInCents * factor, this.currency);
  }

  equals(other: Money): boolean {
    return (
      this.amountInCents === other.amountInCents &&
      this.currency === other.currency
    );
  }

  isGreaterThanOrEqual(other: Money): boolean {
    this.assertSameCurrency(other);
    return this.amountInCents >= other.amountInCents;
  }

  isZero(): boolean {
    return this.amountInCents === 0;
  }

  private assertSameCurrency(other: Money): void {
    if (this.currency !== other.currency) {
      throw new CurrencyMismatchError(this.currency, other.currency);
    }
  }
}
