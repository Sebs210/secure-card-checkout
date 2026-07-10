import { ProductRepository } from '../../domain/catalog/product.repository';
import { DeliveryRepository } from '../../domain/delivery/delivery.repository';
import { TransactionRepository } from '../../domain/payment/transaction.repository';

export interface RepositoryContext {
  products: ProductRepository;
  transactions: TransactionRepository;
  deliveries: DeliveryRepository;
}

/**
 * Runs a closure inside a single database transaction.
 *
 * Reserving stock and creating the PENDING transaction must commit or roll back
 * together — otherwise a crash between the two leaks reserved units that no
 * transaction will ever release. The adapter uses SERIALIZABLE isolation so two
 * concurrent checkouts cannot both reserve the last unit.
 */
export interface UnitOfWork {
  run<T>(work: (repositories: RepositoryContext) => Promise<T>): Promise<T>;
}

export const UNIT_OF_WORK = Symbol('UnitOfWork');
