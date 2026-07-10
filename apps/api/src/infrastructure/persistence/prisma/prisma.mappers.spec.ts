import { Delivery } from '../../../domain/delivery/delivery';
import { Transaction } from '../../../domain/payment/transaction';
import { TransactionStatus } from '../../../domain/payment/transaction-status';
import { Money } from '../../../domain/shared/money';
import { Product } from '../../../domain/catalog/product';
import {
  DeliveryRow,
  toDelivery,
  toDeliveryRow,
  toProduct,
  toProductRow,
  toTransaction,
  toTransactionRow,
  TransactionRow,
} from './prisma.mappers';

const CREATED_AT = new Date('2026-07-10T12:00:00.000Z');

const customer = {
  email: 'buyer@example.com',
  fullName: 'Ada Lovelace',
  phoneNumber: '3001234567',
  legalId: '1020304050',
};
const address = {
  addressLine: 'Cra 7 # 71-21',
  city: 'Bogota',
  region: 'Cundinamarca',
  postalCode: '110231',
};
const items = [
  {
    productId: 'prod_1',
    sku: 'KBD-001',
    name: 'Mechanical Keyboard',
    unitPriceInCents: 42_990_000,
    quantity: 2,
  },
];

describe('prisma mappers', () => {
  describe('product', () => {
    const row = {
      id: 'prod_1',
      sku: 'KBD-001',
      name: 'Mechanical Keyboard',
      description: 'Hot-swappable',
      imageUrl: 'keyboard',
      priceInCents: 42_990_000,
      stock: 10,
      reservedStock: 3,
    };

    it('rebuilds the entity from a row', () => {
      const product = toProduct(row);

      expect(product.id).toBe('prod_1');
      expect(product.price.amountInCents).toBe(42_990_000);
      expect(product.availableStock).toBe(7);
    });

    it('round-trips a product without loss', () => {
      expect(toProductRow(toProduct(row))).toEqual(row);
    });

    it('preserves a reservation across the round trip', () => {
      const product = toProduct(row);
      product.reserve(2);
      expect(toProductRow(product).reservedStock).toBe(5);
    });
  });

  describe('transaction', () => {
    const row: TransactionRow = {
      id: 'txn_1',
      reference: 'SCC-REF-1',
      status: 'PENDING',
      statusMessage: null,
      subtotalInCents: 85_980_000,
      baseFeeInCents: 150_000,
      deliveryFeeInCents: 0,
      totalInCents: 86_130_000,
      items,
      customer,
      deliveryAddress: address,
      card: { brand: 'VISA', lastFour: '4242', installments: 1 },
      gatewayTransactionId: 'gw_1',
      createdAt: CREATED_AT,
      finalizedAt: null,
    };

    it('rebuilds the aggregate from a row', () => {
      const transaction = toTransaction(row);

      expect(transaction.status).toBe(TransactionStatus.PENDING);
      expect(transaction.total.amountInCents).toBe(86_130_000);
      expect(transaction.gatewayTransactionId).toBe('gw_1');
      expect(transaction.deliveryAddress).toEqual(address);
    });

    it('round-trips a settled transaction without loss', () => {
      const transaction = toTransaction(row);
      transaction.settle(TransactionStatus.APPROVED, 'approved', CREATED_AT);

      const roundTripped = toTransaction(toTransactionRow(transaction));

      expect(roundTripped.status).toBe(TransactionStatus.APPROVED);
      expect(roundTripped.statusMessage).toBe('approved');
      expect(roundTripped.finalizedAt).toEqual(CREATED_AT);
    });

    // The JSON columns are snapshots: a later edit to a product's price must
    // never rewrite what the customer actually paid.
    it('keeps the purchased price in the item snapshot', () => {
      const persisted = toTransactionRow(toTransaction(row));
      expect(persisted.items).toEqual(items);
    });

    it('separates the id and reference from the mutable columns', () => {
      const persisted = toTransactionRow(toTransaction(row));
      expect(persisted.id).toBe('txn_1');
      expect(persisted.reference).toBe('SCC-REF-1');
    });
  });

  describe('delivery', () => {
    const row: DeliveryRow = {
      id: 'del_1',
      transactionId: 'txn_1',
      status: 'ASSIGNED',
      customer,
      address,
      items,
      createdAt: CREATED_AT,
    };

    it('rebuilds the entity from a row', () => {
      const delivery = toDelivery(row);

      expect(delivery.transactionId).toBe('txn_1');
      expect(delivery.totalUnits).toBe(2);
    });

    it('round-trips a delivery without loss', () => {
      expect(toDeliveryRow(toDelivery(row))).toEqual(row);
    });
  });

  it('maps a domain-created transaction straight to a row', () => {
    const transaction = Transaction.create({
      id: 'txn_2',
      reference: 'SCC-REF-2',
      items,
      customer,
      deliveryAddress: address,
      card: { brand: 'MASTERCARD', lastFour: '5555', installments: 3 },
      baseFee: Money.fromCents(150_000),
      deliveryFee: Money.fromCents(800_000),
      createdAt: CREATED_AT,
    });

    const row = toTransactionRow(transaction);

    expect(row.status).toBe('PENDING');
    expect(row.totalInCents).toBe(85_980_000 + 150_000 + 800_000);
    expect(row.gatewayTransactionId).toBeNull();
  });

  it('maps a domain-created delivery straight to a row', () => {
    const delivery = Delivery.create({
      id: 'del_2',
      transactionId: 'txn_2',
      customer,
      address,
      items,
      createdAt: CREATED_AT,
    });

    expect(toDeliveryRow(delivery).status).toBe('ASSIGNED');
  });

  it('round-trips a product entity built in the domain', () => {
    const product = Product.rehydrate({
      id: 'prod_9',
      sku: 'SKU-9',
      name: 'Thing',
      description: 'A thing',
      imageUrl: 'thing',
      priceInCents: 1_000_000,
      stock: 1,
      reservedStock: 0,
    });
    expect(toProduct(toProductRow(product)).id).toBe('prod_9');
  });
});
