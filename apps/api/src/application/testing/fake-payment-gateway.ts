import { TransactionStatus } from '../../domain/payment/transaction-status';
import {
  GatewayAcceptanceTokens,
  GatewayChargeRequest,
  GatewayClientConfiguration,
  GatewayEvent,
  GatewayTransaction,
  PaymentGateway,
} from '../ports/payment-gateway.port';

export class FakePaymentGateway implements PaymentGateway {
  /** What `charge` resolves to, unless `chargeError` is set. */
  chargeResult: GatewayTransaction = {
    id: 'gw_txn_1',
    status: TransactionStatus.PENDING,
    statusMessage: null,
  };

  /** When set, `charge` rejects with it instead of resolving. */
  chargeError: Error | null = null;

  fetchTransactionResult: GatewayTransaction = {
    id: 'gw_txn_1',
    status: TransactionStatus.PENDING,
    statusMessage: null,
  };

  fetchTransactionError: Error | null = null;

  /** When set, `verifyAndParseEvent` throws it: a failed checksum. */
  verificationError: Error | null = null;

  parsedEvent: GatewayEvent = {
    gatewayTransactionId: 'gw_txn_1',
    status: TransactionStatus.APPROVED,
    statusMessage: 'Transaction approved',
  };

  acceptanceTokens: GatewayAcceptanceTokens = {
    acceptanceToken: 'acceptance_jwt',
    termsPermalink: 'https://example.test/terms.pdf',
    personalDataAuthToken: 'personal_data_jwt',
    personalDataPermalink: 'https://example.test/personal-data.pdf',
  };

  readonly chargeRequests: GatewayChargeRequest[] = [];
  readonly fetchedTransactionIds: string[] = [];
  acceptanceTokenCalls = 0;

  getClientConfiguration(): GatewayClientConfiguration {
    return {
      tokenizationUrl: 'https://gateway.test/v1/tokens/cards',
      publicKey: 'pub_test_key',
    };
  }

  async fetchAcceptanceTokens(): Promise<GatewayAcceptanceTokens> {
    this.acceptanceTokenCalls += 1;
    return this.acceptanceTokens;
  }

  async charge(request: GatewayChargeRequest): Promise<GatewayTransaction> {
    this.chargeRequests.push(request);
    if (this.chargeError) {
      throw this.chargeError;
    }
    return this.chargeResult;
  }

  async fetchTransaction(
    gatewayTransactionId: string,
  ): Promise<GatewayTransaction> {
    this.fetchedTransactionIds.push(gatewayTransactionId);
    if (this.fetchTransactionError) {
      throw this.fetchTransactionError;
    }
    return this.fetchTransactionResult;
  }

  verifyAndParseEvent(): GatewayEvent {
    if (this.verificationError) {
      throw this.verificationError;
    }
    return this.parsedEvent;
  }
}
