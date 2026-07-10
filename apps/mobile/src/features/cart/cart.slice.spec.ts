import {
  addItem,
  cartReducer,
  clearCart,
  MAX_QUANTITY_PER_LINE,
  removeItem,
  removeLine,
  setQuantity,
  type CartState,
} from './cart.slice';

const state = (lines: CartState['lines'] = []): CartState => ({ lines });

describe('cart reducer', () => {
  it('starts empty', () => {
    expect(cartReducer(undefined, { type: 'init' })).toEqual({ lines: [] });
  });

  describe('addItem', () => {
    it('adds a new line with one unit', () => {
      const next = cartReducer(
        state(),
        addItem({ productId: 'p1', availableStock: 5 }),
      );
      expect(next.lines).toEqual([{ productId: 'p1', quantity: 1 }]);
    });

    it('increments an existing line', () => {
      const next = cartReducer(
        state([{ productId: 'p1', quantity: 2 }]),
        addItem({ productId: 'p1', availableStock: 5 }),
      );
      expect(next.lines[0].quantity).toBe(3);
    });

    it('refuses to add a sold-out product', () => {
      const next = cartReducer(
        state(),
        addItem({ productId: 'p1', availableStock: 0 }),
      );
      expect(next.lines).toEqual([]);
    });

    // The server would reject the order anyway; stopping here saves a round trip
    // and a confusing error.
    it('clamps at the available stock', () => {
      const next = cartReducer(
        state([{ productId: 'p1', quantity: 3 }]),
        addItem({ productId: 'p1', availableStock: 3 }),
      );
      expect(next.lines[0].quantity).toBe(3);
    });

    it('clamps at the per-line cap the backend enforces', () => {
      const next = cartReducer(
        state([{ productId: 'p1', quantity: MAX_QUANTITY_PER_LINE }]),
        addItem({ productId: 'p1', availableStock: 999 }),
      );
      expect(next.lines[0].quantity).toBe(MAX_QUANTITY_PER_LINE);
    });

    it('keeps other lines untouched', () => {
      const next = cartReducer(
        state([
          { productId: 'p1', quantity: 1 },
          { productId: 'p2', quantity: 4 },
        ]),
        addItem({ productId: 'p1', availableStock: 5 }),
      );
      expect(next.lines[1]).toEqual({ productId: 'p2', quantity: 4 });
    });
  });

  describe('removeItem', () => {
    it('decrements a line', () => {
      const next = cartReducer(
        state([{ productId: 'p1', quantity: 2 }]),
        removeItem({ productId: 'p1' }),
      );
      expect(next.lines[0].quantity).toBe(1);
    });

    it('drops the line when the last unit goes', () => {
      const next = cartReducer(
        state([{ productId: 'p1', quantity: 1 }]),
        removeItem({ productId: 'p1' }),
      );
      expect(next.lines).toEqual([]);
    });

    it('ignores a product that is not in the cart', () => {
      const before = state([{ productId: 'p1', quantity: 1 }]);
      expect(
        cartReducer(before, removeItem({ productId: 'ghost' })).lines,
      ).toEqual(before.lines);
    });
  });

  describe('setQuantity', () => {
    it('sets an existing line', () => {
      const next = cartReducer(
        state([{ productId: 'p1', quantity: 1 }]),
        setQuantity({ productId: 'p1', quantity: 4, availableStock: 5 }),
      );
      expect(next.lines[0].quantity).toBe(4);
    });

    it('creates the line when it does not exist', () => {
      const next = cartReducer(
        state(),
        setQuantity({ productId: 'p1', quantity: 2, availableStock: 5 }),
      );
      expect(next.lines).toEqual([{ productId: 'p1', quantity: 2 }]);
    });

    it('removes the line when set to zero', () => {
      const next = cartReducer(
        state([{ productId: 'p1', quantity: 3 }]),
        setQuantity({ productId: 'p1', quantity: 0, availableStock: 5 }),
      );
      expect(next.lines).toEqual([]);
    });

    it('creates nothing when set to zero on a missing line', () => {
      const next = cartReducer(
        state(),
        setQuantity({ productId: 'p1', quantity: 0, availableStock: 5 }),
      );
      expect(next.lines).toEqual([]);
    });

    it('clamps to the available stock', () => {
      const next = cartReducer(
        state(),
        setQuantity({ productId: 'p1', quantity: 99, availableStock: 3 }),
      );
      expect(next.lines[0].quantity).toBe(3);
    });

    it('treats a negative quantity as removal', () => {
      const next = cartReducer(
        state([{ productId: 'p1', quantity: 2 }]),
        setQuantity({ productId: 'p1', quantity: -5, availableStock: 5 }),
      );
      expect(next.lines).toEqual([]);
    });
  });

  it('removeLine drops the whole line regardless of quantity', () => {
    const next = cartReducer(
      state([
        { productId: 'p1', quantity: 9 },
        { productId: 'p2', quantity: 1 },
      ]),
      removeLine({ productId: 'p1' }),
    );
    expect(next.lines).toEqual([{ productId: 'p2', quantity: 1 }]);
  });

  it('clearCart empties it', () => {
    const next = cartReducer(
      state([{ productId: 'p1', quantity: 9 }]),
      clearCart(),
    );
    expect(next.lines).toEqual([]);
  });

  it('never mutates the previous state', () => {
    const before = state([{ productId: 'p1', quantity: 1 }]);
    const snapshot = JSON.stringify(before);
    cartReducer(before, addItem({ productId: 'p1', availableStock: 5 }));
    expect(JSON.stringify(before)).toBe(snapshot);
  });
});
