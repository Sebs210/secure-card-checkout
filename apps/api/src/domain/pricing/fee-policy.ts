import { Money } from '../shared/money';

export interface CheckoutFees {
  baseFee: Money;
  deliveryFee: Money;
}

/**
 * The fees shown on the payment summary screen.
 *
 * Lives in the domain, not in configuration: "free delivery above 200.000 COP"
 * is a commercial rule the business owns, and the mobile app must never compute
 * it — the server-side total is the one that gets signed and charged.
 */
export class FeePolicy {
  /** Flat acquirer fee, 1.500 COP. */
  static readonly BASE_FEE_IN_CENTS = 150_000;

  /** Standard shipping, 8.000 COP. */
  static readonly DELIVERY_FEE_IN_CENTS = 800_000;

  /** Orders of 200.000 COP or more ship for free. */
  static readonly FREE_DELIVERY_THRESHOLD_IN_CENTS = 20_000_000;

  feesFor(subtotal: Money): CheckoutFees {
    const qualifiesForFreeDelivery = subtotal.isGreaterThanOrEqual(
      Money.fromCents(FeePolicy.FREE_DELIVERY_THRESHOLD_IN_CENTS),
    );

    return {
      baseFee: Money.fromCents(FeePolicy.BASE_FEE_IN_CENTS),
      deliveryFee: qualifiesForFreeDelivery
        ? Money.zero()
        : Money.fromCents(FeePolicy.DELIVERY_FEE_IN_CENTS),
    };
  }
}
