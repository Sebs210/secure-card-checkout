import { isTerminalPaymentStatus, PaymentStatus } from './models';

describe('isTerminalPaymentStatus', () => {
  it.each([
    PaymentStatus.APPROVED,
    PaymentStatus.DECLINED,
    PaymentStatus.VOIDED,
    PaymentStatus.ERROR,
  ])('%s is terminal', status => {
    expect(isTerminalPaymentStatus(status)).toBe(true);
  });

  it('PENDING is not terminal, which is what keeps the app polling', () => {
    expect(isTerminalPaymentStatus(PaymentStatus.PENDING)).toBe(false);
  });
});
