import { configureStore } from '@reduxjs/toolkit';
import * as api from '../../data/checkout-api';
import { ApiError } from '../../data/http';
import type { CardFormValues } from '../../domain/card';
import type { Payment } from '../../domain/models';
import {
  beginCheckout,
  checkoutReducer,
  dismissError,
  goToStep,
  loadCheckoutSession,
  loadQuote,
  pollPaymentStatus,
  resetCheckout,
  submitPayment,
} from './checkout.slice';

jest.mock('../../data/checkout-api');
const mocked = api as jest.Mocked<typeof api>;

const session = {
  tokenizationUrl: 'https://gateway.test/v1/tokens/cards',
  publicKey: 'pub_test',
  acceptanceToken: 'acceptance',
  termsPermalink: 'https://terms',
  personalDataAuthToken: 'personal',
  personalDataPermalink: 'https://personal',
};

const payment = (overrides: Partial<Payment> = {}): Payment => ({
  id: 'txn_1',
  reference: 'SCC-REF-1',
  status: 'PENDING',
  statusMessage: null,
  subtotalInCents: 1_000_000,
  baseFeeInCents: 150_000,
  deliveryFeeInCents: 0,
  totalInCents: 1_150_000,
  currency: 'COP',
  cardBrand: 'VISA',
  cardLastFour: '4242',
  installments: 1,
  createdAt: '2026-07-10T12:00:00.000Z',
  finalizedAt: null,
  ...overrides,
});

const cardForm: CardFormValues = {
  number: '4242424242424242',
  holder: 'ADA LOVELACE',
  expiry: '0830',
  cvv: '123',
  installments: 1,
};

const submitArgs = {
  cardForm,
  customer: {
    email: 'buyer@example.com',
    fullName: 'Ada',
    phoneNumber: '3001234567',
    legalId: '1',
  },
  deliveryAddress: {
    addressLine: 'Cra 7',
    city: 'Bogota',
    region: 'Cundinamarca',
    postalCode: '110231',
  },
  items: [{ productId: 'p1', quantity: 1 }],
};

const makeStore = () =>
  configureStore({ reducer: { checkout: checkoutReducer } });
const seeded = async () => {
  const store = makeStore();
  mocked.fetchCheckoutSession.mockResolvedValue(session);
  await store.dispatch(loadCheckoutSession());
  store.dispatch(beginCheckout());
  return store;
};

describe('checkout slice', () => {
  beforeEach(() => {
    jest.useRealTimers();
  });

  it('starts on the cart step with nothing in flight', () => {
    expect(makeStore().getState().checkout).toMatchObject({
      step: 'CART',
      session: null,
      payment: null,
      submitting: false,
      polling: false,
    });
  });

  describe('reducers', () => {
    it('goToStep moves the flow', () => {
      const store = makeStore();
      store.dispatch(goToStep('SUMMARY'));
      expect(store.getState().checkout.step).toBe('SUMMARY');
    });

    it('beginCheckout mints an idempotency key and opens the card form', () => {
      const store = makeStore();
      store.dispatch(beginCheckout());

      const { idempotencyKey, step } = store.getState().checkout;
      expect(idempotencyKey).toMatch(/^[0-9a-f-]{36}$/);
      expect(step).toBe('CARD');
    });

    it('beginCheckout clears a previous attempt', () => {
      const store = makeStore();
      store.dispatch(beginCheckout());
      const first = store.getState().checkout.idempotencyKey;
      store.dispatch(beginCheckout());

      expect(store.getState().checkout.idempotencyKey).not.toBe(first);
      expect(store.getState().checkout.payment).toBeNull();
    });

    it('dismissError clears only the error', () => {
      const store = makeStore();
      store.dispatch(goToStep('SUMMARY'));
      store.dispatch(dismissError());
      expect(store.getState().checkout.error).toBeNull();
      expect(store.getState().checkout.step).toBe('SUMMARY');
    });

    it('resetCheckout returns to the initial state', async () => {
      const store = await seeded();
      store.dispatch(resetCheckout());
      expect(store.getState().checkout).toMatchObject({
        step: 'CART',
        session: null,
      });
    });
  });

  describe('loadCheckoutSession', () => {
    it('stores the session', async () => {
      const store = makeStore();
      mocked.fetchCheckoutSession.mockResolvedValue(session);

      await store.dispatch(loadCheckoutSession());

      expect(store.getState().checkout.session).toEqual(session);
    });

    it('records a failure without crashing', async () => {
      const store = makeStore();
      mocked.fetchCheckoutSession.mockRejectedValue(new Error('offline'));

      await store.dispatch(loadCheckoutSession());

      expect(store.getState().checkout.error).toBe('offline');
    });
  });

  describe('loadQuote', () => {
    it('stores the server-computed quote', async () => {
      const store = makeStore();
      const quote = {
        subtotalInCents: 1_000_000,
        baseFeeInCents: 150_000,
        deliveryFeeInCents: 0,
        totalInCents: 1_150_000,
        currency: 'COP',
      };
      mocked.quoteCart.mockResolvedValue(quote);

      await store.dispatch(loadQuote([{ productId: 'p1', quantity: 1 }]));

      expect(store.getState().checkout.quote).toEqual(quote);
    });

    it('records a failure', async () => {
      const store = makeStore();
      mocked.quoteCart.mockRejectedValue(new Error('boom'));

      await store.dispatch(loadQuote([]));

      expect(store.getState().checkout.error).toBe('boom');
    });
  });

  describe('submitPayment', () => {
    it('tokenizes the card, then charges through our backend', async () => {
      const store = await seeded();
      mocked.tokenizeCard.mockResolvedValue({
        token: 'tok_1',
        brand: 'VISA',
        lastFour: '4242',
      });
      mocked.createPayment.mockResolvedValue(payment({ status: 'APPROVED' }));
      mocked.fetchPayment.mockResolvedValue(payment({ status: 'APPROVED' }));

      await store.dispatch(submitPayment(submitArgs));

      expect(mocked.tokenizeCard).toHaveBeenCalledWith(
        expect.objectContaining({
          number: '4242424242424242',
          cvv: '123',
          expiryMonth: '08',
          expiryYear: '30',
          holder: 'ADA LOVELACE',
        }),
      );
      expect(store.getState().checkout.step).toBe('RESULT');
    });

    it('reuses the idempotency key minted by beginCheckout', async () => {
      const store = await seeded();
      const key = store.getState().checkout.idempotencyKey;
      mocked.tokenizeCard.mockResolvedValue({
        token: 'tok_1',
        brand: 'VISA',
        lastFour: '4242',
      });
      mocked.createPayment.mockResolvedValue(payment({ status: 'APPROVED' }));

      await store.dispatch(submitPayment(submitArgs));

      expect(mocked.createPayment).toHaveBeenCalledWith(
        expect.objectContaining({ idempotencyKey: key }),
      );
    });

    // The PAN and the CVV must never reach the store, or the encrypted-at-rest
    // persistence would happily encrypt them and keep them.
    it('never puts the card number or CVV into the state', async () => {
      const store = await seeded();
      mocked.tokenizeCard.mockResolvedValue({
        token: 'tok_1',
        brand: 'VISA',
        lastFour: '4242',
      });
      mocked.createPayment.mockResolvedValue(payment({ status: 'APPROVED' }));

      await store.dispatch(submitPayment(submitArgs));

      const serialized = JSON.stringify(store.getState());
      expect(serialized).not.toContain('4242424242424242');
      expect(serialized).not.toContain('"cvv"');
      expect(store.getState().checkout.card).toEqual({
        token: 'tok_1',
        brand: 'VISA',
        lastFour: '4242',
        installments: 1,
      });
    });

    it('refuses to submit without a session', async () => {
      const store = makeStore();
      store.dispatch(beginCheckout());

      await store.dispatch(submitPayment(submitArgs));

      expect(store.getState().checkout.error).toMatch(/session expired/i);
      expect(mocked.tokenizeCard).not.toHaveBeenCalled();
    });

    it('refuses to submit an unparseable expiry', async () => {
      const store = await seeded();

      await store.dispatch(
        submitPayment({
          ...submitArgs,
          cardForm: { ...cardForm, expiry: '99' },
        }),
      );

      expect(store.getState().checkout.error).toMatch(
        /expiry date is not valid/i,
      );
    });

    // The unhappy path: back to the summary, keeping the key so a retry of the
    // same order cannot double-charge.
    it('surfaces a rejected card and returns to the summary', async () => {
      const store = await seeded();
      const key = store.getState().checkout.idempotencyKey;
      mocked.tokenizeCard.mockRejectedValue(
        new ApiError('This card was rejected.', 422, 'CARD_REJECTED'),
      );

      await store.dispatch(submitPayment(submitArgs));

      expect(store.getState().checkout).toMatchObject({
        step: 'SUMMARY',
        submitting: false,
        error: 'This card was rejected.',
        idempotencyKey: key,
      });
    });

    it('surfaces a backend failure', async () => {
      const store = await seeded();
      mocked.tokenizeCard.mockResolvedValue({
        token: 'tok_1',
        brand: 'VISA',
        lastFour: '4242',
      });
      mocked.createPayment.mockRejectedValue(
        new ApiError('Only 1 left', 409, 'INSUFFICIENT_STOCK'),
      );

      await store.dispatch(submitPayment(submitArgs));

      expect(store.getState().checkout.error).toBe('Only 1 left');
      expect(store.getState().checkout.step).toBe('SUMMARY');
    });

    it('stays on the processing step while the charge is still pending', async () => {
      const store = await seeded();
      mocked.tokenizeCard.mockResolvedValue({
        token: 'tok_1',
        brand: 'VISA',
        lastFour: '4242',
      });
      mocked.createPayment.mockResolvedValue(payment({ status: 'PENDING' }));
      mocked.fetchPayment.mockReturnValue(new Promise(() => {}));

      await store.dispatch(submitPayment(submitArgs));

      expect(store.getState().checkout.step).toBe('PROCESSING');
    });
  });

  describe('pollPaymentStatus', () => {
    it('returns as soon as the payment settles', async () => {
      const store = makeStore();
      mocked.fetchPayment.mockResolvedValue(payment({ status: 'APPROVED' }));

      await store.dispatch(pollPaymentStatus('txn_1'));

      expect(store.getState().checkout).toMatchObject({
        step: 'RESULT',
        polling: false,
      });
      expect(store.getState().checkout.payment?.status).toBe('APPROVED');
    });

    it('keeps polling while the payment is pending', async () => {
      const store = makeStore();
      mocked.fetchPayment
        .mockResolvedValueOnce(payment({ status: 'PENDING' }))
        .mockResolvedValueOnce(payment({ status: 'DECLINED' }));

      await store.dispatch(pollPaymentStatus('txn_1'));

      expect(mocked.fetchPayment).toHaveBeenCalledTimes(2);
      expect(store.getState().checkout.payment?.status).toBe('DECLINED');
    });

    it('lands on the result screen even when polling fails', async () => {
      const store = makeStore();
      mocked.fetchPayment.mockRejectedValue(new Error('offline'));

      await store.dispatch(pollPaymentStatus('txn_1'));

      expect(store.getState().checkout).toMatchObject({
        step: 'RESULT',
        polling: false,
        error: 'offline',
      });
    });

    it('marks polling while in flight', () => {
      const store = makeStore();
      mocked.fetchPayment.mockReturnValue(new Promise(() => {}));

      void store.dispatch(pollPaymentStatus('txn_1'));

      expect(store.getState().checkout.polling).toBe(true);
    });
  });
});
