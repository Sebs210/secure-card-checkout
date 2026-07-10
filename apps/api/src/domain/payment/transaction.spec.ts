import {
  AmountBelowMinimumError,
  EmptyCartError,
  InvalidTransactionTransitionError,
} from '../shared/domain.error';
import { Money } from '../shared/money';
import { TransactionStatus } from './transaction-status';
import {
  CreateTransactionInput,
  MINIMUM_AMOUNT_IN_CENTS,
  Transaction,
  TransactionItem,
} from './transaction';

const CREATED_AT = new Date('2026-07-10T12:00:00.000Z');
const FINALIZED_AT = new Date('2026-07-10T12:00:05.000Z');

const item = (overrides: Partial<TransactionItem> = {}): TransactionItem => ({
  productId: 'prod_1',
  sku: 'KBD-001',
  name: 'Mechanical Keyboard',
  unitPriceInCents: 1_000_000,
  quantity: 1,
  ...overrides,
});

const makeInput = (
  overrides: Partial<CreateTransactionInput> = {},
): CreateTransactionInput => ({
  id: 'txn_1',
  reference: 'REF-1',
  items: [item()],
  customer: {
    email: 'buyer@example.com',
    fullName: 'Ada Lovelace',
    phoneNumber: '3001234567',
    legalId: '1020304050',
  },
  deliveryAddress: {
    addressLine: 'Cra 7 # 71-21',
    city: 'Bogota',
    region: 'Cundinamarca',
    postalCode: '110231',
  },
  card: { brand: 'VISA', lastFour: '4242', installments: 1 },
  baseFee: Money.fromCents(150_000),
  deliveryFee: Money.fromCents(500_000),
  createdAt: CREATED_AT,
  ...overrides,
});

describe('Transaction', () => {
  describe('create', () => {
    it('starts PENDING, before the gateway has been contacted', () => {
      const transaction = Transaction.create(makeInput());
      expect(transaction.status).toBe(TransactionStatus.PENDING);
      expect(transaction.isPending).toBe(true);
      expect(transaction.isTerminal).toBe(false);
      expect(transaction.gatewayTransactionId).toBeNull();
      expect(transaction.finalizedAt).toBeNull();
    });

    it('derives the subtotal from the line items', () => {
      const transaction = Transaction.create(
        makeInput({
          items: [
            item({ unitPriceInCents: 1_000_000, quantity: 2 }),
            item({
              productId: 'prod_2',
              unitPriceInCents: 500_000,
              quantity: 3,
            }),
          ],
        }),
      );
      expect(transaction.subtotal.amountInCents).toBe(3_500_000);
    });

    it('totals the subtotal plus both fees', () => {
      const transaction = Transaction.create(makeInput());
      expect(transaction.total.amountInCents).toBe(
        1_000_000 + 150_000 + 500_000,
      );
    });

    it('rejects an empty cart', () => {
      expect(() => Transaction.create(makeInput({ items: [] }))).toThrow(
        EmptyCartError,
      );
    });

    it('rejects a total below the gateway minimum', () => {
      expect(() =>
        Transaction.create(
          makeInput({
            items: [item({ unitPriceInCents: 1 })],
            baseFee: Money.zero(),
            deliveryFee: Money.zero(),
          }),
        ),
      ).toThrow(AmountBelowMinimumError);
    });

    it('accepts a total exactly at the minimum', () => {
      const transaction = Transaction.create(
        makeInput({
          items: [item({ unitPriceInCents: MINIMUM_AMOUNT_IN_CENTS })],
          baseFee: Money.zero(),
          deliveryFee: Money.zero(),
        }),
      );
      expect(transaction.total.amountInCents).toBe(MINIMUM_AMOUNT_IN_CENTS);
    });

    it('copies the item list so later mutation of the input cannot corrupt it', () => {
      const items = [item()];
      const transaction = Transaction.create(makeInput({ items }));
      items.push(item({ productId: 'prod_smuggled' }));
      expect(transaction.items).toHaveLength(1);
    });
  });

  describe('attachGatewayTransactionId', () => {
    it('links the local transaction to its remote counterpart', () => {
      const transaction = Transaction.create(makeInput());
      transaction.attachGatewayTransactionId('1292-1602113476-10985');
      expect(transaction.gatewayTransactionId).toBe('1292-1602113476-10985');
    });
  });

  describe('settle', () => {
    it.each([
      TransactionStatus.APPROVED,
      TransactionStatus.DECLINED,
      TransactionStatus.VOIDED,
      TransactionStatus.ERROR,
    ] as const)('moves a PENDING transaction to %s', (status) => {
      const transaction = Transaction.create(makeInput());
      const changed = transaction.settle(status, 'a message', FINALIZED_AT);

      expect(changed).toBe(true);
      expect(transaction.status).toBe(status);
      expect(transaction.statusMessage).toBe('a message');
      expect(transaction.finalizedAt).toEqual(FINALIZED_AT);
      expect(transaction.isTerminal).toBe(true);
      expect(transaction.isPending).toBe(false);
    });

    it('flags approval specifically', () => {
      const transaction = Transaction.create(makeInput());
      transaction.settle(TransactionStatus.APPROVED, null, FINALIZED_AT);
      expect(transaction.isApproved).toBe(true);
    });

    // The webhook and the polling reconciliation race on every payment. The
    // loser must be a no-op, not a second stock decrement.
    it('is a no-op when re-settling into the same status', () => {
      const transaction = Transaction.create(makeInput());
      transaction.settle(TransactionStatus.APPROVED, 'first', FINALIZED_AT);

      const later = new Date('2026-07-10T12:30:00.000Z');
      const changed = transaction.settle(
        TransactionStatus.APPROVED,
        'second',
        later,
      );

      expect(changed).toBe(false);
      expect(transaction.statusMessage).toBe('first');
      expect(transaction.finalizedAt).toEqual(FINALIZED_AT);
    });

    it('refuses to move from one terminal status to a different one', () => {
      const transaction = Transaction.create(makeInput());
      transaction.settle(TransactionStatus.APPROVED, null, FINALIZED_AT);

      expect(() =>
        transaction.settle(TransactionStatus.DECLINED, null, FINALIZED_AT),
      ).toThrow(InvalidTransactionTransitionError);
      expect(transaction.status).toBe(TransactionStatus.APPROVED);
    });

    it('names both ends of the rejected transition', () => {
      const transaction = Transaction.create(makeInput());
      transaction.settle(TransactionStatus.DECLINED, null, FINALIZED_AT);
      expect(() =>
        transaction.settle(TransactionStatus.APPROVED, null, FINALIZED_AT),
      ).toThrow(/DECLINED to APPROVED/);
    });

    it('accepts a null status message', () => {
      const transaction = Transaction.create(makeInput());
      transaction.settle(TransactionStatus.APPROVED, null, FINALIZED_AT);
      expect(transaction.statusMessage).toBeNull();
    });
  });

  it('round-trips through a snapshot', () => {
    const transaction = Transaction.create(makeInput());
    transaction.attachGatewayTransactionId('gw_1');
    transaction.settle(TransactionStatus.APPROVED, 'ok', FINALIZED_AT);

    const restored = Transaction.rehydrate(transaction.toSnapshot());
    expect(restored.toSnapshot()).toEqual(transaction.toSnapshot());
    expect(restored.isApproved).toBe(true);
  });
});
