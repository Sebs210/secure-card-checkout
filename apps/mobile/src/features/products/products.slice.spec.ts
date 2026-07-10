import { configureStore } from '@reduxjs/toolkit';
import * as api from '../../data/checkout-api';
import type { Product } from '../../domain/models';
import { loadProducts, productsReducer } from './products.slice';

jest.mock('../../data/checkout-api');
const fetchProducts = api.fetchProducts as jest.MockedFunction<
  typeof api.fetchProducts
>;

const product: Product = {
  id: 'p1',
  sku: 'P1',
  name: 'Keyboard',
  description: '',
  imageUrl: 'keyboard',
  priceInCents: 1_000_000,
  availableStock: 3,
  isSoldOut: false,
};

const makeStore = () =>
  configureStore({ reducer: { products: productsReducer } });

describe('products slice', () => {
  it('starts idle and empty', () => {
    expect(makeStore().getState().products).toEqual({
      items: [],
      status: 'idle',
      error: null,
    });
  });

  it('goes to loading while the request is in flight', () => {
    const store = makeStore();
    fetchProducts.mockReturnValue(new Promise(() => {}));

    void store.dispatch(loadProducts());

    expect(store.getState().products.status).toBe('loading');
  });

  it('stores the catalog on success', async () => {
    const store = makeStore();
    fetchProducts.mockResolvedValue([product]);

    await store.dispatch(loadProducts());

    expect(store.getState().products).toMatchObject({
      status: 'ready',
      items: [product],
      error: null,
    });
  });

  it('clears a previous error on a new attempt', async () => {
    const store = makeStore();
    fetchProducts.mockRejectedValueOnce(new Error('offline'));
    await store.dispatch(loadProducts());

    fetchProducts.mockReturnValue(new Promise(() => {}));
    void store.dispatch(loadProducts());

    expect(store.getState().products.error).toBeNull();
  });

  it('records the failure message', async () => {
    const store = makeStore();
    fetchProducts.mockRejectedValue(new Error('Could not reach the server'));

    await store.dispatch(loadProducts());

    expect(store.getState().products).toMatchObject({
      status: 'failed',
      error: 'Could not reach the server',
    });
  });

  // Blanking the screen the user is looking at is worse than a stale catalog.
  it('keeps the catalog it already had when a refresh fails', async () => {
    const store = makeStore();
    fetchProducts.mockResolvedValueOnce([product]);
    await store.dispatch(loadProducts());

    fetchProducts.mockRejectedValueOnce(new Error('offline'));
    await store.dispatch(loadProducts());

    expect(store.getState().products.items).toEqual([product]);
  });

  it('falls back to a generic message for a non-Error rejection', async () => {
    const store = makeStore();
    fetchProducts.mockRejectedValue('a string, not an Error');

    await store.dispatch(loadProducts());

    expect(store.getState().products.error).toBe('Could not load the catalog');
  });
});
