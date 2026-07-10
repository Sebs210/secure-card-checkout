import { TransactionCustomer, TransactionItem } from '../payment/transaction';

export interface DeliveryAddress {
  addressLine: string;
  city: string;
  region: string;
  postalCode: string;
}

export const DeliveryStatus = {
  ASSIGNED: 'ASSIGNED',
  SHIPPED: 'SHIPPED',
  DELIVERED: 'DELIVERED',
} as const;

export type DeliveryStatus =
  (typeof DeliveryStatus)[keyof typeof DeliveryStatus];

export interface DeliverySnapshot {
  id: string;
  transactionId: string;
  status: DeliveryStatus;
  customer: TransactionCustomer;
  address: DeliveryAddress;
  items: TransactionItem[];
  createdAt: Date;
}

/**
 * The record that assigns purchased products to a customer.
 *
 * Created exactly once, when a transaction reaches APPROVED. Its existence is
 * therefore the source of truth for "this customer paid for these units".
 */
export class Delivery {
  private constructor(
    readonly id: string,
    readonly transactionId: string,
    private _status: DeliveryStatus,
    readonly customer: TransactionCustomer,
    readonly address: DeliveryAddress,
    readonly items: readonly TransactionItem[],
    readonly createdAt: Date,
  ) {}

  static create(input: {
    id: string;
    transactionId: string;
    customer: TransactionCustomer;
    address: DeliveryAddress;
    items: TransactionItem[];
    createdAt: Date;
  }): Delivery {
    return new Delivery(
      input.id,
      input.transactionId,
      DeliveryStatus.ASSIGNED,
      input.customer,
      input.address,
      [...input.items],
      input.createdAt,
    );
  }

  static rehydrate(snapshot: DeliverySnapshot): Delivery {
    return new Delivery(
      snapshot.id,
      snapshot.transactionId,
      snapshot.status,
      snapshot.customer,
      snapshot.address,
      [...snapshot.items],
      snapshot.createdAt,
    );
  }

  get status(): DeliveryStatus {
    return this._status;
  }

  get totalUnits(): number {
    return this.items.reduce((acc, item) => acc + item.quantity, 0);
  }

  toSnapshot(): DeliverySnapshot {
    return {
      id: this.id,
      transactionId: this.transactionId,
      status: this._status,
      customer: this.customer,
      address: this.address,
      items: [...this.items],
      createdAt: this.createdAt,
    };
  }
}
