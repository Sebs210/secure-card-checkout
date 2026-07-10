import type { CheckoutState } from '../features/checkout/checkout.slice';
import { aPayment } from '../test-utils';
import { checkoutPersistTransform } from './persist-checkout';

const liveState = (overrides: Partial<CheckoutState> = {}): CheckoutState => ({
  step: 'SUMMARY',
  session: {
    tokenizationUrl: 'https://gateway.test/v1/tokens/cards',
    publicKey: 'pub_test',
    acceptanceToken: 'acceptance',
    termsPermalink: 'https://terms',
    personalDataAuthToken: 'personal',
    personalDataPermalink: 'https://personal',
  },
  quote: {
    subtotalInCents: 1,
    baseFeeInCents: 1,
    deliveryFeeInCents: 1,
    totalInCents: 3,
    currency: 'COP',
  },
  card: { token: 'tok_1', brand: 'VISA', lastFour: '4242', installments: 1 },
  payment: aPayment(),
  idempotencyKey: 'key-1',
  submitting: true,
  polling: true,
  error: 'boom',
  ...overrides,
});

const persist = (state: CheckoutState) =>
  checkoutPersistTransform.in(state, 'checkout', {} as never);
const rehydrate = (persisted: unknown) =>
  checkoutPersistTransform.out(persisted as never, 'checkout', {} as never);

describe('checkoutPersistTransform', () => {
  describe('on the way in', () => {
    it('keeps the payment and the idempotency key, and nothing else', () => {
      expect(Object.keys(persist(liveState())).sort()).toEqual([
        'idempotencyKey',
        'payment',
      ]);
    });

    // These acceptance tokens are short-lived JWTs, stale by the next launch.
    it('never persists the checkout session or the quote', () => {
      const persisted = persist(liveState());

      expect(persisted).not.toHaveProperty('session');
      expect(persisted).not.toHaveProperty('quote');
      expect(JSON.stringify(persisted)).not.toContain('tokenizationUrl');
    });

    it('never persists the single-use card token', () => {
      expect(JSON.stringify(persist(liveState()))).not.toContain('tok_1');
    });
  });

  describe('on the way out', () => {
    it('restores the payment and the idempotency key', () => {
      const restored = rehydrate(persist(liveState()));

      expect(restored.payment?.id).toBe('txn_1');
      expect(restored.idempotencyKey).toBe('key-1');
    });

    // Rehydrating `submitting: true` would leave a spinner that never stops.
    it('clears the in-flight flags and the stale error', () => {
      const restored = rehydrate(persist(liveState()));

      expect(restored.submitting).toBe(false);
      expect(restored.polling).toBe(false);
      expect(restored.error).toBeNull();
    });

    it('drops the session, the quote and the card', () => {
      const restored = rehydrate(persist(liveState()));

      expect(restored.session).toBeNull();
      expect(restored.quote).toBeNull();
      expect(restored.card).toBeNull();
    });

    // Reopening the app on a summary screen whose card details died with the
    // form's local state is worse than starting over.
    it('does not resume a half-finished checkout', () => {
      const restored = rehydrate(persist(liveState({ step: 'SUMMARY' })));
      expect(restored.step).toBe('CART');
    });

    it('does not resume mid-checkout after a settled payment either', () => {
      const restored = rehydrate(
        persist(liveState({ step: 'CARD', payment: aPayment({ status: 'APPROVED' }) })),
      );
      expect(restored.step).toBe('CART');
    });

    // The one case worth resuming: the app was killed while a charge was in
    // flight. The user comes back to a screen that is still tracking it.
    it('reopens on the result screen when a payment is still pending', () => {
      const restored = rehydrate(
        persist(liveState({ payment: aPayment({ status: 'PENDING' }) })),
      );

      expect(restored.step).toBe('RESULT');
      expect(restored.payment?.status).toBe('PENDING');
    });

    it('starts clean when nothing was ever persisted', () => {
      const restored = rehydrate({ payment: null, idempotencyKey: null });

      expect(restored).toMatchObject({ step: 'CART', payment: null });
    });
  });
});
