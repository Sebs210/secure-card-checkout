import { createTransform } from 'redux-persist';
import type { CheckoutState } from '../features/checkout/checkout.slice';

/**
 * Narrows what the checkout slice persists to the payment itself.
 *
 * The brief asks for the *transaction data* to survive a restart, and that is
 * all that should. Persisting the rest was actively wrong:
 *
 * - `step` reopened the app halfway through a checkout, on a summary screen
 *   whose card details had died with the form's local state.
 * - `session` holds short-lived acceptance JWTs that are stale by the next
 *   launch; `quote` is stale the moment the cart changes.
 * - `submitting` and `polling` would rehydrate as true and never clear.
 *
 * `idempotencyKey` rides along on purpose: it is what makes a retry of a payment
 * that was interrupted safe rather than a second charge.
 */
export const persistableCheckoutFields = ['payment', 'idempotencyKey'] as const;

type PersistedCheckout = Pick<
  CheckoutState,
  (typeof persistableCheckoutFields)[number]
>;

const rehydrated = (persisted: PersistedCheckout): CheckoutState => ({
  step: persisted.payment?.status === 'PENDING' ? 'RESULT' : 'CART',
  session: null,
  quote: null,
  card: null,
  payment: persisted.payment ?? null,
  idempotencyKey: persisted.idempotencyKey ?? null,
  submitting: false,
  polling: false,
  error: null,
});

export const checkoutPersistTransform = createTransform<
  CheckoutState,
  PersistedCheckout
>(
  (state): PersistedCheckout => ({
    payment: state.payment,
    idempotencyKey: state.idempotencyKey,
  }),
  (persisted): CheckoutState => rehydrated(persisted),
  { whitelist: ['checkout'] },
);
