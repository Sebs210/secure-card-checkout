import { Delivery } from './delivery';

/** Driven port. Implemented by the persistence adapter. */
export interface DeliveryRepository {
  save(delivery: Delivery): Promise<void>;

  findByTransactionId(transactionId: string): Promise<Delivery | null>;
}

export const DELIVERY_REPOSITORY = Symbol('DeliveryRepository');
