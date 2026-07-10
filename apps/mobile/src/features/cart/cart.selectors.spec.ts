import type { RootState } from '../../app/store';
import type { Product } from '../../domain/models';
import {
  selectCartEntries,
  selectCartItemCount,
  selectCartSubtotalInCents,
  selectIsCartEmpty,
  selectPaymentItems,
  selectQuantityOf,
} from './cart.selectors';

const product = (id: string, priceInCents: number): Product => ({
  id,
  sku: id.toUpperCase(),
  name: id,
  description: '',
  imageUrl: 'keyboard',
  priceInCents,
  availableStock: 10,
  isSoldOut: false,
});

const buildState = (
  lines: Array<{ productId: string; quantity: number }>,
  products: Product[],
): RootState =>
  ({
    cart: { lines },
    products: { items: products, status: 'ready', error: null },
    checkout: {},
  } as unknown as RootState);

describe('cart selectors', () => {
  const products = [product('p1', 1_000_000), product('p2', 500_000)];

  it('joins the cart onto the catalog', () => {
    const entries = selectCartEntries(
      buildState([{ productId: 'p1', quantity: 3 }], products),
    );

    expect(entries).toEqual([
      { product: products[0], quantity: 3, lineTotalInCents: 3_000_000 },
    ]);
  });

  // The cart is persisted across launches; the catalog is not. They can
  // legitimately disagree after a restock, and a hole would crash the render.
  it('drops a line whose product left the catalog', () => {
    const entries = selectCartEntries(
      buildState(
        [
          { productId: 'p1', quantity: 1 },
          { productId: 'ghost', quantity: 1 },
        ],
        products,
      ),
    );

    expect(entries).toHaveLength(1);
    expect(entries[0].product.id).toBe('p1');
  });

  it('sums the subtotal across lines', () => {
    const state = buildState(
      [
        { productId: 'p1', quantity: 2 },
        { productId: 'p2', quantity: 3 },
      ],
      products,
    );

    expect(selectCartSubtotalInCents(state)).toBe(2_000_000 + 1_500_000);
  });

  it('excludes a vanished product from the subtotal', () => {
    const state = buildState(
      [
        { productId: 'p1', quantity: 1 },
        { productId: 'ghost', quantity: 9 },
      ],
      products,
    );

    expect(selectCartSubtotalInCents(state)).toBe(1_000_000);
  });

  it('counts units, not lines', () => {
    const state = buildState(
      [
        { productId: 'p1', quantity: 2 },
        { productId: 'p2', quantity: 3 },
      ],
      products,
    );

    expect(selectCartItemCount(state)).toBe(5);
  });

  it('reports emptiness', () => {
    expect(selectIsCartEmpty(buildState([], products))).toBe(true);
    expect(
      selectIsCartEmpty(
        buildState([{ productId: 'p1', quantity: 1 }], products),
      ),
    ).toBe(false);
  });

  it('reads the quantity of one product', () => {
    const state = buildState([{ productId: 'p1', quantity: 4 }], products);

    expect(selectQuantityOf('p1')(state)).toBe(4);
    expect(selectQuantityOf('p2')(state)).toBe(0);
  });

  it('builds the payment payload from the raw lines, catalog or not', () => {
    const state = buildState([{ productId: 'ghost', quantity: 2 }], products);

    expect(selectPaymentItems(state)).toEqual([
      { productId: 'ghost', quantity: 2 },
    ]);
  });

  it('memoizes: the same state yields the same array reference', () => {
    const state = buildState([{ productId: 'p1', quantity: 1 }], products);

    expect(selectCartEntries(state)).toBe(selectCartEntries(state));
  });
});
