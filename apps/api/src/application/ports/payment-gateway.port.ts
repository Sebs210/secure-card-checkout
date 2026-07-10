import { TransactionStatus } from '../../domain/payment/transaction-status';

/**
 * Everything the checkout needs from the card processor, expressed in our own
 * vocabulary. No provider name, no HTTP, no signature scheme leaks through this
 * interface — swapping processors means writing one new adapter.
 */

export interface GatewayClientConfiguration {
  /** Where the mobile app POSTs the raw card to exchange it for a token. */
  tokenizationUrl: string;
  /** Safe to ship inside the app bundle; only authorises tokenization. */
  publicKey: string;
}

export interface GatewayAcceptanceTokens {
  acceptanceToken: string;
  termsPermalink: string;
  personalDataAuthToken: string;
  personalDataPermalink: string;
}

export interface GatewayChargeRequest {
  reference: string;
  amountInCents: number;
  customerEmail: string;
  cardToken: string;
  installments: number;
  acceptanceToken: string;
  personalDataAuthToken: string;
}

export interface GatewayTransaction {
  id: string;
  status: TransactionStatus;
  statusMessage: string | null;
}

export interface GatewayEvent {
  gatewayTransactionId: string;
  status: TransactionStatus;
  statusMessage: string | null;
}

export interface PaymentGateway {
  getClientConfiguration(): GatewayClientConfiguration;

  fetchAcceptanceTokens(): Promise<GatewayAcceptanceTokens>;

  /**
   * Card authorisation is asynchronous: a successful call usually resolves to
   * PENDING, not to a final status. Callers must reconcile afterwards.
   */
  charge(request: GatewayChargeRequest): Promise<GatewayTransaction>;

  fetchTransaction(gatewayTransactionId: string): Promise<GatewayTransaction>;

  /**
   * Verifies the event's checksum against the shared secret and parses it.
   * Throws {@link GatewayEventVerificationError} on a bad signature — an
   * unverified event is indistinguishable from an attacker marking their own
   * transaction APPROVED.
   */
  verifyAndParseEvent(rawEvent: unknown): GatewayEvent;
}

export const PAYMENT_GATEWAY = Symbol('PaymentGateway');
