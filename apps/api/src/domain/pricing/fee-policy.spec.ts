import { Money } from '../shared/money';
import { FeePolicy } from './fee-policy';

describe('FeePolicy', () => {
  const policy = new FeePolicy();
  const threshold = FeePolicy.FREE_DELIVERY_THRESHOLD_IN_CENTS;

  it('always charges the flat base fee', () => {
    expect(policy.feesFor(Money.fromCents(1)).baseFee.amountInCents).toBe(
      FeePolicy.BASE_FEE_IN_CENTS,
    );
    expect(
      policy.feesFor(Money.fromCents(threshold)).baseFee.amountInCents,
    ).toBe(FeePolicy.BASE_FEE_IN_CENTS);
  });

  it('charges delivery below the free-shipping threshold', () => {
    const fees = policy.feesFor(Money.fromCents(threshold - 1));
    expect(fees.deliveryFee.amountInCents).toBe(
      FeePolicy.DELIVERY_FEE_IN_CENTS,
    );
  });

  it('ships free exactly at the threshold', () => {
    expect(
      policy.feesFor(Money.fromCents(threshold)).deliveryFee.isZero(),
    ).toBe(true);
  });

  it('ships free above the threshold', () => {
    expect(
      policy.feesFor(Money.fromCents(threshold + 1)).deliveryFee.isZero(),
    ).toBe(true);
  });
});
