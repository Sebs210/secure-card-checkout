import { Product } from '../../../domain/catalog/product';
import { Delivery, DeliveryStatus } from '../../../domain/delivery/delivery';
import {
  Transaction,
  TransactionCard,
  TransactionCustomer,
  TransactionItem,
} from '../../../domain/payment/transaction';
import { TransactionStatus } from '../../../domain/payment/transaction-status';
import { DeliveryAddress } from '../../../domain/shared/address';

/**
 * Translates between database rows and domain entities.
 *
 * The JSON columns are immutable snapshots taken at checkout time, so they are
 * cast rather than validated: a row we wrote ourselves is trusted, and a schema
 * change would be a migration, not a runtime branch.
 */

export interface ProductRow {
  id: string;
  sku: string;
  name: string;
  description: string;
  imageUrl: string;
  priceInCents: number;
  stock: number;
  reservedStock: number;
}

export interface TransactionRow {
  id: string;
  reference: string;
  status: string;
  statusMessage: string | null;
  subtotalInCents: number;
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  totalInCents: number;
  items: unknown;
  customer: unknown;
  deliveryAddress: unknown;
  card: unknown;
  gatewayTransactionId: string | null;
  createdAt: Date;
  finalizedAt: Date | null;
}

export interface DeliveryRow {
  id: string;
  transactionId: string;
  status: string;
  customer: unknown;
  address: unknown;
  items: unknown;
  createdAt: Date;
}

export const toProduct = (row: ProductRow): Product =>
  Product.rehydrate({
    id: row.id,
    sku: row.sku,
    name: row.name,
    description: row.description,
    imageUrl: row.imageUrl,
    priceInCents: row.priceInCents,
    stock: row.stock,
    reservedStock: row.reservedStock,
  });

export const toProductRow = (product: Product): ProductRow =>
  product.toSnapshot();

export const toTransaction = (row: TransactionRow): Transaction =>
  Transaction.rehydrate({
    id: row.id,
    reference: row.reference,
    status: row.status as TransactionStatus,
    statusMessage: row.statusMessage,
    subtotalInCents: row.subtotalInCents,
    baseFeeInCents: row.baseFeeInCents,
    deliveryFeeInCents: row.deliveryFeeInCents,
    totalInCents: row.totalInCents,
    items: row.items as TransactionItem[],
    customer: row.customer as TransactionCustomer,
    deliveryAddress: row.deliveryAddress as DeliveryAddress,
    card: row.card as TransactionCard,
    gatewayTransactionId: row.gatewayTransactionId,
    createdAt: row.createdAt,
    finalizedAt: row.finalizedAt,
  });

export const toTransactionRow = (transaction: Transaction) => {
  const snapshot = transaction.toSnapshot();
  return {
    ...snapshot,
    items: snapshot.items as unknown as object,
    customer: snapshot.customer as unknown as object,
    deliveryAddress: snapshot.deliveryAddress as unknown as object,
    card: snapshot.card as unknown as object,
  };
};

export const toDelivery = (row: DeliveryRow): Delivery =>
  Delivery.rehydrate({
    id: row.id,
    transactionId: row.transactionId,
    status: row.status as DeliveryStatus,
    customer: row.customer as TransactionCustomer,
    address: row.address as DeliveryAddress,
    items: row.items as TransactionItem[],
    createdAt: row.createdAt,
  });

export const toDeliveryRow = (delivery: Delivery) => {
  const snapshot = delivery.toSnapshot();
  return {
    ...snapshot,
    customer: snapshot.customer as unknown as object,
    address: snapshot.address as unknown as object,
    items: snapshot.items as unknown as object,
  };
};
