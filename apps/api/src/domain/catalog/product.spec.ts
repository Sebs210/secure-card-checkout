import {
  InsufficientStockError,
  InvalidStockOperationError,
} from '../shared/domain.error';
import { Product, ProductSnapshot } from './product';

const baseSnapshot: ProductSnapshot = {
  id: 'prod_1',
  sku: 'KBD-001',
  name: 'Mechanical Keyboard',
  description: 'Hot-swappable, 75% layout',
  imageUrl: 'keyboard.png',
  priceInCents: 42_990_000,
  stock: 10,
  reservedStock: 0,
};

const makeProduct = (overrides: Partial<ProductSnapshot> = {}): Product =>
  Product.rehydrate({ ...baseSnapshot, ...overrides });

describe('Product', () => {
  describe('rehydrate', () => {
    it('rejects negative stock', () => {
      expect(() => makeProduct({ stock: -1 })).toThrow(
        InvalidStockOperationError,
      );
    });

    it('rejects fractional stock', () => {
      expect(() => makeProduct({ stock: 1.5 })).toThrow(
        InvalidStockOperationError,
      );
    });

    it('rejects negative reserved stock', () => {
      expect(() => makeProduct({ reservedStock: -1 })).toThrow(
        InvalidStockOperationError,
      );
    });

    it('rejects reserved stock exceeding physical stock', () => {
      expect(() => makeProduct({ stock: 2, reservedStock: 3 })).toThrow(
        InvalidStockOperationError,
      );
    });
  });

  describe('availableStock', () => {
    it('is physical stock minus what is already reserved', () => {
      expect(makeProduct({ stock: 10, reservedStock: 4 }).availableStock).toBe(
        6,
      );
    });

    it('reports sold out when everything is reserved', () => {
      expect(makeProduct({ stock: 3, reservedStock: 3 }).isSoldOut).toBe(true);
    });

    it('is not sold out while units remain', () => {
      expect(makeProduct({ stock: 3, reservedStock: 2 }).isSoldOut).toBe(false);
    });
  });

  describe('reserve', () => {
    it('holds units without removing them from physical stock', () => {
      const product = makeProduct({ stock: 5 });
      product.reserve(2);
      expect(product.stock).toBe(5);
      expect(product.reservedStock).toBe(2);
      expect(product.availableStock).toBe(3);
    });

    it('allows reserving exactly the available stock', () => {
      const product = makeProduct({ stock: 5, reservedStock: 3 });
      product.reserve(2);
      expect(product.availableStock).toBe(0);
    });

    it('refuses to oversell', () => {
      const product = makeProduct({ stock: 5, reservedStock: 3 });
      expect(() => product.reserve(3)).toThrow(InsufficientStockError);
    });

    it('reports how many units were requested versus available', () => {
      const product = makeProduct({ stock: 5, reservedStock: 4 });
      expect(() => product.reserve(2)).toThrow(
        expect.objectContaining({ requested: 2, available: 1 }) as Error,
      );
    });

    it('leaves stock untouched when it throws', () => {
      const product = makeProduct({ stock: 1 });
      expect(() => product.reserve(2)).toThrow(InsufficientStockError);
      expect(product.reservedStock).toBe(0);
      expect(product.availableStock).toBe(1);
    });

    it.each([0, -1, 1.5])('rejects a quantity of %p', (quantity) => {
      expect(() => makeProduct().reserve(quantity)).toThrow(
        InvalidStockOperationError,
      );
    });
  });

  describe('confirmReservation', () => {
    it('removes the units from physical stock for good', () => {
      const product = makeProduct({ stock: 5 });
      product.reserve(2);
      product.confirmReservation(2);
      expect(product.stock).toBe(3);
      expect(product.reservedStock).toBe(0);
      expect(product.availableStock).toBe(3);
    });

    it('refuses to confirm more than was reserved', () => {
      const product = makeProduct({ stock: 5 });
      product.reserve(1);
      expect(() => product.confirmReservation(2)).toThrow(
        InvalidStockOperationError,
      );
    });

    it('refuses to confirm when nothing was reserved', () => {
      expect(() => makeProduct().confirmReservation(1)).toThrow(
        InvalidStockOperationError,
      );
    });
  });

  describe('releaseReservation', () => {
    it('puts the units back on sale', () => {
      const product = makeProduct({ stock: 5 });
      product.reserve(2);
      product.releaseReservation(2);
      expect(product.stock).toBe(5);
      expect(product.reservedStock).toBe(0);
      expect(product.availableStock).toBe(5);
    });

    it('refuses to release more than was reserved', () => {
      const product = makeProduct({ stock: 5 });
      product.reserve(1);
      expect(() => product.releaseReservation(2)).toThrow(
        InvalidStockOperationError,
      );
    });
  });

  describe('reserve then settle', () => {
    it('a confirmed reservation and a released one are not interchangeable', () => {
      const confirmed = makeProduct({ stock: 5 });
      confirmed.reserve(2);
      confirmed.confirmReservation(2);

      const released = makeProduct({ stock: 5 });
      released.reserve(2);
      released.releaseReservation(2);

      expect(confirmed.stock).toBe(3);
      expect(released.stock).toBe(5);
      expect(confirmed.availableStock).toBe(released.availableStock - 2);
    });
  });

  describe('totalFor', () => {
    it('multiplies the unit price by the quantity', () => {
      expect(makeProduct().totalFor(3).amountInCents).toBe(42_990_000 * 3);
    });

    it('rejects a non-positive quantity', () => {
      expect(() => makeProduct().totalFor(0)).toThrow(
        InvalidStockOperationError,
      );
    });
  });

  it('round-trips through a snapshot', () => {
    const product = makeProduct({ stock: 7, reservedStock: 2 });
    expect(Product.rehydrate(product.toSnapshot()).toSnapshot()).toEqual(
      product.toSnapshot(),
    );
  });
});
