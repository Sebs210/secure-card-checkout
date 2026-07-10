/**
 * Base class for every expected, business-rule violation.
 *
 * `code` is a stable, machine-readable identifier: the HTTP layer maps it to a
 * status code, and the mobile app maps it to a user-facing message. Renaming a
 * code is a breaking API change.
 */
export abstract class DomainError extends Error {
  abstract readonly code: string;

  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class InvalidMoneyError extends DomainError {
  readonly code = 'INVALID_MONEY';
}

export class CurrencyMismatchError extends DomainError {
  readonly code = 'CURRENCY_MISMATCH';

  constructor(left: string, right: string) {
    super(`Cannot operate on different currencies: ${left} and ${right}`);
  }
}

export class InsufficientStockError extends DomainError {
  readonly code = 'INSUFFICIENT_STOCK';

  constructor(
    readonly productId: string,
    readonly requested: number,
    readonly available: number,
  ) {
    super(
      `Product ${productId} has ${available} unit(s) available, ${requested} requested`,
    );
  }
}

export class InvalidStockOperationError extends DomainError {
  readonly code = 'INVALID_STOCK_OPERATION';
}

export class InvalidTransactionTransitionError extends DomainError {
  readonly code = 'INVALID_TRANSACTION_TRANSITION';

  constructor(from: string, to: string) {
    super(`Cannot transition transaction from ${from} to ${to}`);
  }
}

export class EmptyCartError extends DomainError {
  readonly code = 'EMPTY_CART';

  constructor() {
    super('A transaction requires at least one item');
  }
}

export class AmountBelowMinimumError extends DomainError {
  readonly code = 'AMOUNT_BELOW_MINIMUM';

  constructor(amountInCents: number, minimumInCents: number) {
    super(
      `Amount ${amountInCents} is below the minimum accepted ${minimumInCents}`,
    );
  }
}

export class ProductNotFoundError extends DomainError {
  readonly code = 'PRODUCT_NOT_FOUND';

  constructor(productId: string) {
    super(`Product ${productId} does not exist`);
  }
}

export class TransactionNotFoundError extends DomainError {
  readonly code = 'TRANSACTION_NOT_FOUND';

  constructor(transactionId: string) {
    super(`Transaction ${transactionId} does not exist`);
  }
}

export class InvalidCustomerError extends DomainError {
  readonly code = 'INVALID_CUSTOMER';
}
