import { Delivery } from '../../domain/delivery/delivery';
import { Product } from '../../domain/catalog/product';
import { Transaction } from '../../domain/payment/transaction';
import { TerminalTransactionStatus } from '../../domain/payment/transaction-status';
import { TransactionNotFoundError } from '../../domain/shared/domain.error';
import { Clock } from '../ports/clock.port';
import { IdGenerator } from '../ports/id-generator.port';
import { RepositoryContext, UnitOfWork } from '../ports/unit-of-work.port';

/**
 * Drives a transaction to its terminal state and applies every consequence:
 * stock is confirmed or released, and an approved payment yields a Delivery.
 *
 * Called from two racing callers — the inbound webhook and the polling
 * reconciliation — so it must be idempotent. Idempotency comes from
 * `Transaction.settle()` returning false on a same-status re-settle, which
 * short-circuits before any stock is touched.
 */
export class FinalizeTransactionUseCase {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly clock: Clock,
    private readonly idGenerator: IdGenerator,
  ) {}

  async execute(
    transactionId: string,
    status: TerminalTransactionStatus,
    statusMessage: string | null,
  ): Promise<Transaction> {
    return this.unitOfWork.run(async (repositories) => {
      const transaction =
        await repositories.transactions.findById(transactionId);
      if (!transaction) {
        throw new TransactionNotFoundError(transactionId);
      }

      const changed = transaction.settle(
        status,
        statusMessage,
        this.clock.now(),
      );
      if (!changed) {
        return transaction;
      }

      await this.settleStock(repositories, transaction);

      if (transaction.isApproved) {
        await this.assignDelivery(repositories, transaction);
      }

      await repositories.transactions.save(transaction);
      return transaction;
    });
  }

  private async settleStock(
    repositories: RepositoryContext,
    transaction: Transaction,
  ): Promise<void> {
    const products = await repositories.products.findByIds(
      transaction.items.map((item) => item.productId),
    );
    const productsById = new Map<string, Product>(
      products.map((product) => [product.id, product]),
    );

    for (const item of transaction.items) {
      const product = productsById.get(item.productId);
      // A product removed from the catalog mid-flight has no reservation left
      // to settle; the payment outcome still stands.
      if (!product) {
        continue;
      }
      if (transaction.isApproved) {
        product.confirmReservation(item.quantity);
      } else {
        product.releaseReservation(item.quantity);
      }
    }

    await repositories.products.saveMany(products);
  }

  private async assignDelivery(
    repositories: RepositoryContext,
    transaction: Transaction,
  ): Promise<void> {
    const existing = await repositories.deliveries.findByTransactionId(
      transaction.id,
    );
    if (existing) {
      return;
    }

    await repositories.deliveries.save(
      Delivery.create({
        id: this.idGenerator.newId(),
        transactionId: transaction.id,
        customer: transaction.customer,
        address: transaction.deliveryAddress,
        items: [...transaction.items],
        createdAt: this.clock.now(),
      }),
    );
  }
}
