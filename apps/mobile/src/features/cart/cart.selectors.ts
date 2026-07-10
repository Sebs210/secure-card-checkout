import { createSelector } from '@reduxjs/toolkit';
import type { RootState } from '../../app/store';
import type { Product } from '../../domain/models';

export interface CartEntry {
  product: Product;
  quantity: number;
  lineTotalInCents: number;
}

const selectCartLines = (state: RootState) => state.cart.lines;
const selectProductItems = (state: RootState) => state.products.items;

/**
 * Joins the cart onto the catalog.
 *
 * A line whose product vanished from the catalog is dropped rather than
 * rendered as a hole: the cart is persisted across launches and the catalog is
 * not, so they can legitimately disagree after a restock.
 */
export const selectCartEntries = createSelector(
  [selectCartLines, selectProductItems],
  (lines, products): CartEntry[] => {
    const byId = new Map(products.map(product => [product.id, product]));

    return lines.flatMap(line => {
      const product = byId.get(line.productId);
      if (!product) {
        return [];
      }
      return [
        {
          product,
          quantity: line.quantity,
          lineTotalInCents: product.priceInCents * line.quantity,
        },
      ];
    });
  },
);

export const selectCartItemCount = createSelector([selectCartLines], lines =>
  lines.reduce((total, line) => total + line.quantity, 0),
);

export const selectCartSubtotalInCents = createSelector(
  [selectCartEntries],
  entries =>
    entries.reduce((total, entry) => total + entry.lineTotalInCents, 0),
);

export const selectIsCartEmpty = createSelector(
  [selectCartLines],
  lines => lines.length === 0,
);

export const selectQuantityOf = (productId: string) =>
  createSelector(
    [selectCartLines],
    lines => lines.find(line => line.productId === productId)?.quantity ?? 0,
  );

/** The payload for /checkout/quote and POST /payments. */
export const selectPaymentItems = createSelector([selectCartLines], lines =>
  lines.map(line => ({ productId: line.productId, quantity: line.quantity })),
);
