import {
  InsufficientStockError,
  InvalidStockOperationError,
} from '../shared/domain.error';
import { Money } from '../shared/money';

export interface ProductSnapshot {
  id: string;
  sku: string;
  name: string;
  description: string;
  imageUrl: string;
  priceInCents: number;
  stock: number;
  reservedStock: number;
}

/**
 * A catalog item with a two-phase stock model.
 *
 * `stock` is what physically exists; `reservedStock` is the slice of it already
 * committed to in-flight transactions. Only `availableStock` may be sold.
 * The split is what lets a payment sit in PENDING without either overselling
 * the product or removing it from the catalog prematurely.
 */
export class Product {
  private constructor(
    readonly id: string,
    readonly sku: string,
    readonly name: string,
    readonly description: string,
    readonly imageUrl: string,
    readonly price: Money,
    private _stock: number,
    private _reservedStock: number,
  ) {}

  static rehydrate(snapshot: ProductSnapshot): Product {
    if (!Number.isInteger(snapshot.stock) || snapshot.stock < 0) {
      throw new InvalidStockOperationError(
        `Stock must be a non-negative integer, got ${snapshot.stock}`,
      );
    }
    if (
      !Number.isInteger(snapshot.reservedStock) ||
      snapshot.reservedStock < 0
    ) {
      throw new InvalidStockOperationError(
        `Reserved stock must be a non-negative integer, got ${snapshot.reservedStock}`,
      );
    }
    if (snapshot.reservedStock > snapshot.stock) {
      throw new InvalidStockOperationError(
        `Reserved stock (${snapshot.reservedStock}) cannot exceed stock (${snapshot.stock})`,
      );
    }
    return new Product(
      snapshot.id,
      snapshot.sku,
      snapshot.name,
      snapshot.description,
      snapshot.imageUrl,
      Money.fromCents(snapshot.priceInCents),
      snapshot.stock,
      snapshot.reservedStock,
    );
  }

  get stock(): number {
    return this._stock;
  }

  get reservedStock(): number {
    return this._reservedStock;
  }

  get availableStock(): number {
    return this._stock - this._reservedStock;
  }

  get isSoldOut(): boolean {
    return this.availableStock === 0;
  }

  /** Holds `quantity` units for a transaction that has not settled yet. */
  reserve(quantity: number): void {
    this.assertPositiveQuantity(quantity);
    if (quantity > this.availableStock) {
      throw new InsufficientStockError(this.id, quantity, this.availableStock);
    }
    this._reservedStock += quantity;
  }

  /** The payment was approved: the units leave the warehouse for good. */
  confirmReservation(quantity: number): void {
    this.assertPositiveQuantity(quantity);
    this.assertReserved(quantity);
    this._stock -= quantity;
    this._reservedStock -= quantity;
  }

  /** The payment failed: the units go back on sale. */
  releaseReservation(quantity: number): void {
    this.assertPositiveQuantity(quantity);
    this.assertReserved(quantity);
    this._reservedStock -= quantity;
  }

  totalFor(quantity: number): Money {
    this.assertPositiveQuantity(quantity);
    return this.price.multiply(quantity);
  }

  toSnapshot(): ProductSnapshot {
    return {
      id: this.id,
      sku: this.sku,
      name: this.name,
      description: this.description,
      imageUrl: this.imageUrl,
      priceInCents: this.price.amountInCents,
      stock: this._stock,
      reservedStock: this._reservedStock,
    };
  }

  private assertPositiveQuantity(quantity: number): void {
    if (!Number.isInteger(quantity) || quantity <= 0) {
      throw new InvalidStockOperationError(
        `Quantity must be a positive integer, got ${quantity}`,
      );
    }
  }

  private assertReserved(quantity: number): void {
    if (quantity > this._reservedStock) {
      throw new InvalidStockOperationError(
        `Cannot settle ${quantity} unit(s) of product ${this.id}: only ${this._reservedStock} reserved`,
      );
    }
  }
}
