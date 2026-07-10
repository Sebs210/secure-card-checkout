import { createSlice, type PayloadAction } from '@reduxjs/toolkit';
import type { CartLine } from '../../domain/models';

export interface CartState {
  lines: CartLine[];
}

const initialState: CartState = { lines: [] };

/** Guardrail matching the backend's per-line cap. */
export const MAX_QUANTITY_PER_LINE = 50;

const clamp = (quantity: number, max: number): number =>
  Math.max(0, Math.min(quantity, max, MAX_QUANTITY_PER_LINE));

const cartSlice = createSlice({
  name: 'cart',
  initialState,
  reducers: {
    /**
     * `availableStock` is passed in rather than read from the products slice:
     * a reducer must stay a pure function of its own state and the action.
     */
    addItem: (
      state,
      action: PayloadAction<{ productId: string; availableStock: number }>,
    ) => {
      const { productId, availableStock } = action.payload;
      const line = state.lines.find(
        candidate => candidate.productId === productId,
      );

      if (!line) {
        if (availableStock > 0) {
          state.lines.push({ productId, quantity: 1 });
        }
        return;
      }
      line.quantity = clamp(line.quantity + 1, availableStock);
    },

    removeItem: (state, action: PayloadAction<{ productId: string }>) => {
      const index = state.lines.findIndex(
        line => line.productId === action.payload.productId,
      );
      if (index === -1) {
        return;
      }
      const line = state.lines[index];
      if (line.quantity <= 1) {
        state.lines.splice(index, 1);
        return;
      }
      line.quantity -= 1;
    },

    setQuantity: (
      state,
      action: PayloadAction<{
        productId: string;
        quantity: number;
        availableStock: number;
      }>,
    ) => {
      const { productId, quantity, availableStock } = action.payload;
      const next = clamp(quantity, availableStock);
      const index = state.lines.findIndex(line => line.productId === productId);

      if (next === 0) {
        if (index !== -1) {
          state.lines.splice(index, 1);
        }
        return;
      }
      if (index === -1) {
        state.lines.push({ productId, quantity: next });
        return;
      }
      state.lines[index].quantity = next;
    },

    removeLine: (state, action: PayloadAction<{ productId: string }>) => {
      state.lines = state.lines.filter(
        line => line.productId !== action.payload.productId,
      );
    },

    clearCart: state => {
      state.lines = [];
    },
  },
});

export const { addItem, removeItem, setQuantity, removeLine, clearCart } =
  cartSlice.actions;
export const cartReducer = cartSlice.reducer;
