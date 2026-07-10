import { FakePaymentGateway } from '../testing/fake-payment-gateway';
import { GetCheckoutSessionUseCase } from './get-checkout-session.use-case';

describe('GetCheckoutSessionUseCase', () => {
  let gateway: FakePaymentGateway;
  let useCase: GetCheckoutSessionUseCase;

  beforeEach(() => {
    gateway = new FakePaymentGateway();
    useCase = new GetCheckoutSessionUseCase(gateway);
  });

  it('hands the app the tokenization endpoint and the public key', async () => {
    const session = await useCase.execute();

    expect(session.tokenizationUrl).toBe(
      'https://gateway.test/v1/tokens/cards',
    );
    expect(session.publicKey).toBe('pub_test_key');
  });

  it('includes the acceptance tokens and the documents to show the user', async () => {
    const session = await useCase.execute();

    expect(session).toMatchObject({
      acceptanceToken: 'acceptance_jwt',
      termsPermalink: 'https://example.test/terms.pdf',
      personalDataAuthToken: 'personal_data_jwt',
      personalDataPermalink: 'https://example.test/personal-data.pdf',
    });
  });

  // Acceptance tokens are short-lived JWTs, so they must be fetched per checkout
  // rather than cached at boot.
  it('fetches fresh acceptance tokens on every call', async () => {
    await useCase.execute();
    await useCase.execute();

    expect(gateway.acceptanceTokenCalls).toBe(2);
  });

  it('never exposes a private key or secret', async () => {
    const session = await useCase.execute();

    expect(JSON.stringify(session)).not.toMatch(
      /prv_|integrity|events_secret/i,
    );
  });
});
