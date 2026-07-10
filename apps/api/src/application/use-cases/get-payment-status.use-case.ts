import { Transaction } from '../../domain/payment/transaction';
import {
  isTerminalStatus,
  TransactionStatus,
} from '../../domain/payment/transaction-status';
import { TransactionNotFoundError } from '../../domain/shared/domain.error';
import { Clock } from '../ports/clock.port';
import { PaymentGateway } from '../ports/payment-gateway.port';
import { UnitOfWork } from '../ports/unit-of-work.port';
import { FinalizeTransactionUseCase } from './finalize-transaction.use-case';

/**
 * A PENDING transaction that never received a gateway id is presumed dead after
 * this long, and its reserved stock is released.
 *
 * Without it, a charge request that died mid-flight would hold its units
 * forever. There is no cron on Lambda, so the sweep happens on read.
 */
export const PENDING_TIMEOUT_MS = 10 * 60 * 1000;

/**
 * Reads a transaction, reconciling it against the gateway when it is still
 * PENDING. This is what the mobile app polls after submitting a payment.
 */
export class GetPaymentStatusUseCase {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly gateway: PaymentGateway,
    private readonly finalizeTransaction: FinalizeTransactionUseCase,
    private readonly clock: Clock,
  ) {}

  async execute(transactionId: string): Promise<Transaction> {
    const transaction = await this.unitOfWork.run((repositories) =>
      repositories.transactions.findById(transactionId),
    );
    if (!transaction) {
      throw new TransactionNotFoundError(transactionId);
    }
    if (!transaction.isPending) {
      return transaction;
    }

    if (transaction.gatewayTransactionId) {
      return this.reconcileWithGateway(transaction);
    }
    return this.expireIfStale(transaction);
  }

  private async reconcileWithGateway(
    transaction: Transaction,
  ): Promise<Transaction> {
    const remote = await this.gateway.fetchTransaction(
      transaction.gatewayTransactionId as string,
    );
    if (!isTerminalStatus(remote.status)) {
      return transaction;
    }
    return this.finalizeTransaction.execute(
      transaction.id,
      remote.status,
      remote.statusMessage,
    );
  }

  private async expireIfStale(transaction: Transaction): Promise<Transaction> {
    const elapsedMs =
      this.clock.now().getTime() - transaction.createdAt.getTime();
    if (elapsedMs < PENDING_TIMEOUT_MS) {
      return transaction;
    }
    return this.finalizeTransaction.execute(
      transaction.id,
      TransactionStatus.ERROR,
      'The payment expired before the gateway acknowledged it',
    );
  }
}
