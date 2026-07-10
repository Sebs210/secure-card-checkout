import { createAsyncThunk, createSlice } from '@reduxjs/toolkit';
import { fetchProducts } from '../../data/checkout-api';
import type { Product } from '../../domain/models';

export interface ProductsState {
  items: Product[];
  status: 'idle' | 'loading' | 'ready' | 'failed';
  error: string | null;
}

const initialState: ProductsState = {
  items: [],
  status: 'idle',
  error: null,
};

export const loadProducts = createAsyncThunk<
  Product[],
  void,
  { rejectValue: string }
>('products/load', async (_, { rejectWithValue }) => {
  try {
    return await fetchProducts();
  } catch (error) {
    return rejectWithValue(
      error instanceof Error ? error.message : 'Could not load the catalog',
    );
  }
});

const productsSlice = createSlice({
  name: 'products',
  initialState,
  reducers: {},
  extraReducers: builder => {
    builder
      .addCase(loadProducts.pending, state => {
        state.status = 'loading';
        state.error = null;
      })
      .addCase(loadProducts.fulfilled, (state, action) => {
        state.status = 'ready';
        state.items = action.payload;
      })
      .addCase(loadProducts.rejected, (state, action) => {
        state.status = 'failed';
        // Keep whatever catalog we already had: a failed refresh should not
        // blank the screen the user is looking at.
        state.error = action.payload ?? 'Could not load the catalog';
      });
  },
});

export const productsReducer = productsSlice.reducer;
