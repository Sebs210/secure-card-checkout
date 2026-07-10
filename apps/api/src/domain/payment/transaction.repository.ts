import { Transaction } from './transaction';

/** Driven port. Implemented by the persistence adapter. */
export interface TransactionRepository {
  save(transaction: Transaction): Promise<void>;

  findById(id: string): Promise<Transaction | null>;

  findByReference(reference: string): Promise<Transaction | null>;

  findByGatewayTransactionId(
    gatewayTransactionId: string,
  ): Promise<Transaction | null>;

  /** Backs the `Idempotency-Key` header on payment creation. */
  findByIdempotencyKey(idempotencyKey: string): Promise<Transaction | null>;

  linkIdempotencyKey(
    idempotencyKey: string,
    transactionId: string,
  ): Promise<void>;
}

export const TRANSACTION_REPOSITORY = Symbol('TransactionRepository');
