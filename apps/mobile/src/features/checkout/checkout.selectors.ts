import type { RootState } from '../../app/store';
import { PaymentStatus } from '../../domain/models';

export const selectCheckoutStep = (state: RootState) => state.checkout.step;
export const selectCheckoutSession = (state: RootState) =>
  state.checkout.session;
export const selectQuote = (state: RootState) => state.checkout.quote;
export const selectPayment = (state: RootState) => state.checkout.payment;
export const selectCheckoutError = (state: RootState) => state.checkout.error;
export const selectIsSubmitting = (state: RootState) =>
  state.checkout.submitting;
export const selectIsPolling = (state: RootState) => state.checkout.polling;
export const selectTokenizedCard = (state: RootState) => state.checkout.card;

export const selectIsPaymentApproved = (state: RootState) =>
  state.checkout.payment?.status === PaymentStatus.APPROVED;

/**
 * True when the app was killed or backgrounded with a payment still in flight.
 * The root component uses it to resume polling on cold start, which is what
 * keeps a half-finished payment from being silently lost.
 */
export const selectHasPaymentInFlight = (state: RootState): boolean => {
  const payment = state.checkout.payment;
  return payment !== null && payment.status === PaymentStatus.PENDING;
};
