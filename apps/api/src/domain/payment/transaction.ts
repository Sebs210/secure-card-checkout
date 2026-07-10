import { DeliveryAddress } from '../shared/address';
import {
  AmountBelowMinimumError,
  EmptyCartError,
  InvalidTransactionTransitionError,
} from '../shared/domain.error';
import { Money } from '../shared/money';
import {
  isTerminalStatus,
  TerminalTransactionStatus,
  TransactionStatus,
} from './transaction-status';

/** The gateway rejects card payments under 1.500 COP. */
export const MINIMUM_AMOUNT_IN_CENTS = 150_000;

export interface TransactionItem {
  productId: string;
  sku: string;
  name: string;
  unitPriceInCents: number;
  quantity: number;
}

export interface TransactionCustomer {
  email: string;
  fullName: string;
  phoneNumber: string;
  legalId: string;
}

export interface TransactionCard {
  brand: string;
  lastFour: string;
  installments: number;
}

export interface TransactionSnapshot {
  id: string;
  reference: string;
  status: TransactionStatus;
  statusMessage: string | null;
  subtotalInCents: number;
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  totalInCents: number;
  items: TransactionItem[];
  customer: TransactionCustomer;
  deliveryAddress: DeliveryAddress;
  card: TransactionCard;
  gatewayTransactionId: string | null;
  createdAt: Date;
  finalizedAt: Date | null;
}

export interface CreateTransactionInput {
  id: string;
  reference: string;
  items: TransactionItem[];
  customer: TransactionCustomer;
  deliveryAddress: DeliveryAddress;
  card: TransactionCard;
  baseFee: Money;
  deliveryFee: Money;
  createdAt: Date;
}

/**
 * The transaction aggregate. It owns the payment lifecycle and refuses to leave
 * a terminal state.
 *
 * That guard is what makes settlement idempotent: the webhook and the polling
 * reconciliation race each other on every payment, and whichever loses gets an
 * `InvalidTransactionTransitionError` instead of double-decrementing stock.
 */
export class Transaction {
  private constructor(
    readonly id: string,
    readonly reference: string,
    private _status: TransactionStatus,
    private _statusMessage: string | null,
    readonly subtotal: Money,
    readonly baseFee: Money,
    readonly deliveryFee: Money,
    readonly total: Money,
    readonly items: readonly TransactionItem[],
    readonly customer: TransactionCustomer,
    readonly deliveryAddress: DeliveryAddress,
    readonly card: TransactionCard,
    private _gatewayTransactionId: string | null,
    readonly createdAt: Date,
    private _finalizedAt: Date | null,
  ) {}

  /** A new transaction is born PENDING, before the gateway has been contacted. */
  static create(input: CreateTransactionInput): Transaction {
    if (input.items.length === 0) {
      throw new EmptyCartError();
    }

    const subtotal = input.items.reduce(
      (acc, item) =>
        acc.add(Money.fromCents(item.unitPriceInCents).multiply(item.quantity)),
      Money.zero(),
    );
    const total = subtotal.add(input.baseFee).add(input.deliveryFee);

    if (total.amountInCents < MINIMUM_AMOUNT_IN_CENTS) {
      throw new AmountBelowMinimumError(
        total.amountInCents,
        MINIMUM_AMOUNT_IN_CENTS,
      );
    }

    return new Transaction(
      input.id,
      input.reference,
      TransactionStatus.PENDING,
      null,
      subtotal,
      input.baseFee,
      input.deliveryFee,
      total,
      [...input.items],
      input.customer,
      input.deliveryAddress,
      input.card,
      null,
      input.createdAt,
      null,
    );
  }

  static rehydrate(snapshot: TransactionSnapshot): Transaction {
    return new Transaction(
      snapshot.id,
      snapshot.reference,
      snapshot.status,
      snapshot.statusMessage,
      Money.fromCents(snapshot.subtotalInCents),
      Money.fromCents(snapshot.baseFeeInCents),
      Money.fromCents(snapshot.deliveryFeeInCents),
      Money.fromCents(snapshot.totalInCents),
      [...snapshot.items],
      snapshot.customer,
      snapshot.deliveryAddress,
      snapshot.card,
      snapshot.gatewayTransactionId,
      snapshot.createdAt,
      snapshot.finalizedAt,
    );
  }

  get status(): TransactionStatus {
    return this._status;
  }

  get statusMessage(): string | null {
    return this._statusMessage;
  }

  get gatewayTransactionId(): string | null {
    return this._gatewayTransactionId;
  }

  get finalizedAt(): Date | null {
    return this._finalizedAt;
  }

  get isPending(): boolean {
    return this._status === TransactionStatus.PENDING;
  }

  get isTerminal(): boolean {
    return isTerminalStatus(this._status);
  }

  get isApproved(): boolean {
    return this._status === TransactionStatus.APPROVED;
  }

  /** Links the local transaction to its remote counterpart, for reconciliation. */
  attachGatewayTransactionId(gatewayTransactionId: string): void {
    this._gatewayTransactionId = gatewayTransactionId;
  }

  /**
   * Moves the transaction to its final state. Returns `false` when the
   * transaction had already settled into that same state, so callers can treat
   * a duplicate webhook as a no-op rather than an error.
   */
  settle(
    status: TerminalTransactionStatus,
    statusMessage: string | null,
    finalizedAt: Date,
  ): boolean {
    if (this._status === status) {
      return false;
    }
    if (this.isTerminal) {
      throw new InvalidTransactionTransitionError(this._status, status);
    }
    this._status = status;
    this._statusMessage = statusMessage;
    this._finalizedAt = finalizedAt;
    return true;
  }

  toSnapshot(): TransactionSnapshot {
    return {
      id: this.id,
      reference: this.reference,
      status: this._status,
      statusMessage: this._statusMessage,
      subtotalInCents: this.subtotal.amountInCents,
      baseFeeInCents: this.baseFee.amountInCents,
      deliveryFeeInCents: this.deliveryFee.amountInCents,
      totalInCents: this.total.amountInCents,
      items: [...this.items],
      customer: this.customer,
      deliveryAddress: this.deliveryAddress,
      card: this.card,
      gatewayTransactionId: this._gatewayTransactionId,
      createdAt: this.createdAt,
      finalizedAt: this._finalizedAt,
    };
  }
}
