import type { RootState } from '../../app/store';
import { aPayment } from '../../test-utils';
import {
  selectCheckoutError,
  selectCheckoutSession,
  selectCheckoutStep,
  selectHasPaymentInFlight,
  selectIsPaymentApproved,
  selectIsPolling,
  selectIsSubmitting,
  selectPayment,
  selectQuote,
  selectTokenizedCard,
} from './checkout.selectors';

const stateWith = (checkout: Partial<RootState['checkout']>): RootState =>
  ({
    checkout: {
      step: 'CART',
      session: null,
      quote: null,
      card: null,
      payment: null,
      idempotencyKey: null,
      submitting: false,
      polling: false,
      error: null,
      ...checkout,
    },
  } as RootState);

describe('checkout selectors', () => {
  it('reads the plain fields', () => {
    const state = stateWith({
      step: 'SUMMARY',
      error: 'boom',
      submitting: true,
      polling: true,
      quote: null,
      card: { token: 'tok', brand: 'VISA', lastFour: '4242', installments: 1 },
    });

    expect(selectCheckoutStep(state)).toBe('SUMMARY');
    expect(selectCheckoutError(state)).toBe('boom');
    expect(selectIsSubmitting(state)).toBe(true);
    expect(selectIsPolling(state)).toBe(true);
    expect(selectQuote(state)).toBeNull();
    expect(selectCheckoutSession(state)).toBeNull();
    expect(selectPayment(state)).toBeNull();
    expect(selectTokenizedCard(state)?.lastFour).toBe('4242');
  });

  it('reports approval only for an APPROVED payment', () => {
    expect(selectIsPaymentApproved(stateWith({ payment: aPayment() }))).toBe(
      true,
    );
    expect(
      selectIsPaymentApproved(
        stateWith({ payment: aPayment({ status: 'DECLINED' }) }),
      ),
    ).toBe(false);
    expect(selectIsPaymentApproved(stateWith({}))).toBe(false);
  });

  // This is what resumes the poll on cold start after the app was killed
  // mid-payment. Getting it wrong loses the transaction silently.
  describe('selectHasPaymentInFlight', () => {
    it('is true for a persisted PENDING payment', () => {
      expect(
        selectHasPaymentInFlight(
          stateWith({ payment: aPayment({ status: 'PENDING' }) }),
        ),
      ).toBe(true);
    });

    it('is false when there is no payment', () => {
      expect(selectHasPaymentInFlight(stateWith({}))).toBe(false);
    });

    it.each(['APPROVED', 'DECLINED', 'VOIDED', 'ERROR'] as const)(
      'is false for a settled %s payment',
      status => {
        expect(
          selectHasPaymentInFlight(
            stateWith({ payment: aPayment({ status }) }),
          ),
        ).toBe(false);
      },
    );
  });
});
