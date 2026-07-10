import { Product, ProductSnapshot } from '../../domain/catalog/product';
import { ProductRepository } from '../../domain/catalog/product.repository';
import { Delivery, DeliverySnapshot } from '../../domain/delivery/delivery';
import { DeliveryRepository } from '../../domain/delivery/delivery.repository';
import {
  Transaction,
  TransactionSnapshot,
} from '../../domain/payment/transaction';
import { TransactionRepository } from '../../domain/payment/transaction.repository';
import { RepositoryContext, UnitOfWork } from '../ports/unit-of-work.port';

/**
 * Stores snapshots rather than entity references, and rehydrates on every read.
 *
 * That mirrors a real database: a mutation that was never `save`d must not be
 * visible to the next reader. Holding live object references would hide exactly
 * the bugs these tests exist to catch.
 */
export class InMemoryUnitOfWork implements UnitOfWork {
  readonly products = new Map<string, ProductSnapshot>();
  readonly transactions = new Map<string, TransactionSnapshot>();
  readonly deliveries = new Map<string, DeliverySnapshot>();
  readonly idempotencyKeys = new Map<string, string>();

  /** Number of times `run` was entered; asserts we do not over-open transactions. */
  runCount = 0;

  seedProducts(...products: Product[]): void {
    for (const product of products) {
      this.products.set(product.id, product.toSnapshot());
    }
  }

  seedTransaction(transaction: Transaction): void {
    this.transactions.set(transaction.id, transaction.toSnapshot());
  }

  productById(id: string): Product {
    const snapshot = this.products.get(id);
    if (!snapshot) {
      throw new Error(`Test setup error: product ${id} was never seeded`);
    }
    return Product.rehydrate(snapshot);
  }

  transactionById(id: string): Transaction {
    const snapshot = this.transactions.get(id);
    if (!snapshot) {
      throw new Error(`Test setup error: transaction ${id} was never created`);
    }
    return Transaction.rehydrate(snapshot);
  }

  deliveriesForTransaction(transactionId: string): Delivery[] {
    return [...this.deliveries.values()]
      .filter((snapshot) => snapshot.transactionId === transactionId)
      .map((snapshot) => Delivery.rehydrate(snapshot));
  }

  async run<T>(
    work: (repositories: RepositoryContext) => Promise<T>,
  ): Promise<T> {
    this.runCount += 1;
    return work({
      products: this.productRepository(),
      transactions: this.transactionRepository(),
      deliveries: this.deliveryRepository(),
    });
  }

  private productRepository(): ProductRepository {
    return {
      findAll: async () =>
        [...this.products.values()].map((snapshot) =>
          Product.rehydrate(snapshot),
        ),
      findByIds: async (ids) =>
        ids
          .map((id) => this.products.get(id))
          .filter((snapshot): snapshot is ProductSnapshot => Boolean(snapshot))
          .map((snapshot) => Product.rehydrate(snapshot)),
      save: async (product) => {
        this.products.set(product.id, product.toSnapshot());
      },
      saveMany: async (products) => {
        for (const product of products) {
          this.products.set(product.id, product.toSnapshot());
        }
      },
    };
  }

  private transactionRepository(): TransactionRepository {
    const find = (
      predicate: (snapshot: TransactionSnapshot) => boolean,
    ): Transaction | null => {
      const snapshot = [...this.transactions.values()].find(predicate);
      return snapshot ? Transaction.rehydrate(snapshot) : null;
    };

    return {
      save: async (transaction) => {
        this.transactions.set(transaction.id, transaction.toSnapshot());
      },
      findById: async (id) => find((snapshot) => snapshot.id === id),
      findByReference: async (reference) =>
        find((snapshot) => snapshot.reference === reference),
      findByGatewayTransactionId: async (gatewayTransactionId) =>
        find(
          (snapshot) => snapshot.gatewayTransactionId === gatewayTransactionId,
        ),
      findByIdempotencyKey: async (key) => {
        const transactionId = this.idempotencyKeys.get(key);
        return transactionId
          ? find((snapshot) => snapshot.id === transactionId)
          : null;
      },
      linkIdempotencyKey: async (key, transactionId) => {
        this.idempotencyKeys.set(key, transactionId);
      },
    };
  }

  private deliveryRepository(): DeliveryRepository {
    return {
      save: async (delivery) => {
        this.deliveries.set(delivery.id, delivery.toSnapshot());
      },
      findByTransactionId: async (transactionId) => {
        const snapshot = [...this.deliveries.values()].find(
          (candidate) => candidate.transactionId === transactionId,
        );
        return snapshot ? Delivery.rehydrate(snapshot) : null;
      },
    };
  }
}
