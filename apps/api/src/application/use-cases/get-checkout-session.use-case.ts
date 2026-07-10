import { PaymentGateway } from '../ports/payment-gateway.port';

export interface CheckoutSession {
  tokenizationUrl: string;
  publicKey: string;
  acceptanceToken: string;
  termsPermalink: string;
  personalDataAuthToken: string;
  personalDataPermalink: string;
}

/**
 * Hands the mobile app everything it needs to tokenize a card, and nothing more.
 *
 * The app therefore ships with no gateway URL or key baked in: the backend is
 * the single source of truth for provider configuration, and rotating a key
 * never requires a new app release.
 */
export class GetCheckoutSessionUseCase {
  constructor(private readonly gateway: PaymentGateway) {}

  async execute(): Promise<CheckoutSession> {
    const configuration = this.gateway.getClientConfiguration();
    const acceptance = await this.gateway.fetchAcceptanceTokens();

    return {
      tokenizationUrl: configuration.tokenizationUrl,
      publicKey: configuration.publicKey,
      acceptanceToken: acceptance.acceptanceToken,
      termsPermalink: acceptance.termsPermalink,
      personalDataAuthToken: acceptance.personalDataAuthToken,
      personalDataPermalink: acceptance.personalDataPermalink,
    };
  }
}
