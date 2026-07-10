import { isTerminalStatus } from '../../domain/payment/transaction-status';
import { InvalidTransactionTransitionError } from '../../domain/shared/domain.error';
import { PaymentGateway } from '../ports/payment-gateway.port';
import { UnitOfWork } from '../ports/unit-of-work.port';
import { FinalizeTransactionUseCase } from './finalize-transaction.use-case';

export const GatewayEventOutcome = {
  FINALIZED: 'FINALIZED',
  IGNORED_UNKNOWN_TRANSACTION: 'IGNORED_UNKNOWN_TRANSACTION',
  IGNORED_NON_TERMINAL: 'IGNORED_NON_TERMINAL',
  IGNORED_ALREADY_SETTLED: 'IGNORED_ALREADY_SETTLED',
} as const;

export type GatewayEventOutcome =
  (typeof GatewayEventOutcome)[keyof typeof GatewayEventOutcome];

/**
 * Handles an inbound gateway event.
 *
 * Every path other than a failed checksum ends in success, because the gateway
 * retries on any non-2xx response. An event for a transaction we do not know,
 * or one that already settled, is a fact about the world rather than an error —
 * acknowledge it and stop the retries.
 */
export class HandleGatewayEventUseCase {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly gateway: PaymentGateway,
    private readonly finalizeTransaction: FinalizeTransactionUseCase,
  ) {}

  async execute(rawEvent: unknown): Promise<GatewayEventOutcome> {
    // Throws GatewayEventVerificationError on a bad checksum, which the HTTP
    // layer turns into a 401. Never swallow it.
    const event = this.gateway.verifyAndParseEvent(rawEvent);

    const transaction = await this.unitOfWork.run((repositories) =>
      repositories.transactions.findByGatewayTransactionId(
        event.gatewayTransactionId,
      ),
    );
    if (!transaction) {
      return GatewayEventOutcome.IGNORED_UNKNOWN_TRANSACTION;
    }
    if (!isTerminalStatus(event.status)) {
      return GatewayEventOutcome.IGNORED_NON_TERMINAL;
    }

    try {
      await this.finalizeTransaction.execute(
        transaction.id,
        event.status,
        event.statusMessage,
      );
      return GatewayEventOutcome.FINALIZED;
    } catch (error) {
      // The polling reconciliation won the race and settled it differently.
      // Whoever wrote first wins; re-delivering will not change that.
      if (error instanceof InvalidTransactionTransitionError) {
        return GatewayEventOutcome.IGNORED_ALREADY_SETTLED;
      }
      throw error;
    }
  }
}
