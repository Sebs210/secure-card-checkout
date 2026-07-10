import type { CheckoutSession } from '../domain/models';
import {
  createPayment,
  fetchCheckoutSession,
  fetchPayment,
  fetchProducts,
  quoteCart,
  tokenizeCard,
} from './checkout-api';

const fetchMock = () => globalThis.fetch as jest.Mock;

const ok = (body: unknown) => ({
  ok: true,
  status: 200,
  json: async () => body,
});
const fail = (status: number, body: unknown) => ({
  ok: false,
  status,
  json: async () => body,
});

const session: CheckoutSession = {
  tokenizationUrl: 'https://gateway.test/v1/tokens/cards',
  publicKey: 'pub_test',
  acceptanceToken: 'acceptance',
  termsPermalink: 'https://terms',
  personalDataAuthToken: 'personal',
  personalDataPermalink: 'https://personal',
};

const lastCall = () => fetchMock().mock.calls[0];
const lastBody = () => JSON.parse(lastCall()[1].body);

describe('catalog and checkout endpoints', () => {
  it('fetches the products', async () => {
    fetchMock().mockResolvedValue(ok([{ id: 'prod_1' }]));

    await expect(fetchProducts()).resolves.toEqual([{ id: 'prod_1' }]);
    expect(lastCall()[0]).toMatch(/\/products$/);
  });

  it('fetches the checkout session', async () => {
    fetchMock().mockResolvedValue(ok(session));

    await expect(fetchCheckoutSession()).resolves.toEqual(session);
    expect(lastCall()[0]).toMatch(/\/checkout\/session$/);
  });

  it('asks the server to price the cart', async () => {
    fetchMock().mockResolvedValue(ok({ totalInCents: 100 }));

    await quoteCart([{ productId: 'prod_1', quantity: 2 }]);

    expect(lastCall()[0]).toMatch(/\/checkout\/quote$/);
    expect(lastBody()).toEqual({
      items: [{ productId: 'prod_1', quantity: 2 }],
    });
  });

  it('fetches a payment by id', async () => {
    fetchMock().mockResolvedValue(ok({ id: 'txn_1' }));

    await fetchPayment('txn_1');

    expect(lastCall()[0]).toMatch(/\/payments\/txn_1$/);
  });
});

describe('createPayment', () => {
  const args = {
    items: [{ productId: 'prod_1', quantity: 1 }],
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
    card: { token: 'tok_1', brand: 'VISA', lastFour: '4242', installments: 1 },
    idempotencyKey: 'key-1',
  };

  it('sends the idempotency key as a header, not in the body', async () => {
    fetchMock().mockResolvedValue(ok({ id: 'txn_1' }));

    await createPayment(args);

    expect(lastCall()[1].headers['Idempotency-Key']).toBe('key-1');
    expect(lastBody()).not.toHaveProperty('idempotencyKey');
  });

  it('sends the tokenized card, never a PAN', async () => {
    fetchMock().mockResolvedValue(ok({ id: 'txn_1' }));

    await createPayment(args);

    expect(lastBody().card).toEqual(args.card);
    expect(lastCall()[1].body).not.toMatch(/\d{16}/);
  });

  it('never sends an amount: the server prices the order', async () => {
    fetchMock().mockResolvedValue(ok({ id: 'txn_1' }));

    await createPayment(args);

    const body = lastBody();
    expect(body).not.toHaveProperty('totalInCents');
    expect(body).not.toHaveProperty('amount');
  });

  // A transport-level retry could double-charge if the first request landed.
  it('is not retried automatically', async () => {
    fetchMock().mockRejectedValue(new TypeError('Network request failed'));

    await expect(createPayment(args)).rejects.toThrow();
    expect(fetchMock()).toHaveBeenCalledTimes(1);
  });
});

describe('tokenizeCard', () => {
  const card = {
    session,
    number: '4242424242424242',
    cvv: '123',
    expiryMonth: '08',
    expiryYear: '30',
    holder: 'ADA LOVELACE',
  };

  it('posts the card to the provider, not to our backend', async () => {
    fetchMock().mockResolvedValue(
      ok({ data: { id: 'tok_1', brand: 'VISA', last_four: '4242' } }),
    );

    await tokenizeCard(card);

    expect(lastCall()[0]).toBe('https://gateway.test/v1/tokens/cards');
    expect(lastCall()[1].headers.Authorization).toBe('Bearer pub_test');
  });

  it('maps the provider’s snake_case response to our shape', async () => {
    fetchMock().mockResolvedValue(
      ok({ data: { id: 'tok_1', brand: 'VISA', last_four: '4242' } }),
    );

    await expect(tokenizeCard(card)).resolves.toEqual({
      token: 'tok_1',
      brand: 'VISA',
      lastFour: '4242',
    });
  });

  it('sends the fields the provider expects', async () => {
    fetchMock().mockResolvedValue(
      ok({ data: { id: 'tok_1', brand: 'VISA', last_four: '4242' } }),
    );

    await tokenizeCard(card);

    expect(lastBody()).toEqual({
      number: '4242424242424242',
      cvc: '123',
      exp_month: '08',
      exp_year: '30',
      card_holder: 'ADA LOVELACE',
    });
  });

  // The sandbox rejects any card but its two test PANs *here*, with a 422 —
  // not later at charge time. Verified against the live sandbox.
  it('turns the provider’s 422 into an actionable message', async () => {
    fetchMock().mockResolvedValue(
      fail(422, { error: { messages: { number: ['no aceptada'] } } }),
    );

    await expect(tokenizeCard(card)).rejects.toMatchObject({
      code: 'CARD_REJECTED',
      status: 422,
    });
    await expect(tokenizeCard(card)).rejects.toThrow(
      /only the documented test cards/i,
    );
  });

  it('passes any other failure straight through', async () => {
    fetchMock().mockRejectedValue(new TypeError('Network request failed'));

    await expect(tokenizeCard(card)).rejects.toMatchObject({ isNetwork: true });
  });
});
