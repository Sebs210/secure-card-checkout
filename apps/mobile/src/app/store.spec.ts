import AsyncStorage from '@react-native-async-storage/async-storage';
import { addItem } from '../features/cart/cart.slice';
import { buildStore, rootReducer } from './store';

const KEY = 'b'.repeat(64);

const flush = () =>
  new Promise<void>(resolve => {
    setTimeout(resolve, 50);
  });

describe('rootReducer', () => {
  it('composes the three slices', () => {
    const state = rootReducer(undefined, { type: 'init' });
    expect(Object.keys(state).sort()).toEqual(['cart', 'checkout', 'products']);
  });
});

describe('buildStore', () => {
  it('refuses to build without an encryption key', () => {
    expect(() => buildStore('')).toThrow(/without an encryption key/);
  });

  it('starts from the initial state', () => {
    const { store } = buildStore(KEY);
    expect(store.getState().cart.lines).toEqual([]);
  });

  it('accepts dispatches through the persisted reducer', () => {
    const { store } = buildStore(KEY);

    store.dispatch(addItem({ productId: 'p1', availableStock: 5 }));

    expect(store.getState().cart.lines).toEqual([
      { productId: 'p1', quantity: 1 },
    ]);
  });

  it('tolerates redux-persist’s non-serializable actions', () => {
    const { store } = buildStore(KEY);
    expect(() => store.dispatch({ type: 'persist/PERSIST' })).not.toThrow();
  });

  // The whole point: what lands in AsyncStorage must be unreadable.
  it('writes ciphertext to AsyncStorage, never the plain cart', async () => {
    const { store } = buildStore(KEY);
    store.dispatch(addItem({ productId: 'prod_secret', availableStock: 5 }));
    await flush();

    const written = (AsyncStorage.setItem as jest.Mock).mock.calls.map(
      ([, value]) => value as string,
    );
    expect(written.length).toBeGreaterThan(0);
    expect(written.join('')).not.toContain('prod_secret');
  });

  // The catalog is a cache of a public endpoint: re-fetching it is cheaper and
  // fresher than restoring it, and it would bloat the encrypted blob.
  it('persists the cart and checkout, but not the catalog', async () => {
    const { store } = buildStore(KEY);
    store.dispatch(addItem({ productId: 'p1', availableStock: 5 }));
    await flush();

    // redux-persist writes one root key whose value maps slice name -> payload.
    const calls = (AsyncStorage.setItem as jest.Mock).mock.calls;
    const [key, value] = calls[calls.length - 1] as [string, string];

    expect(key).toBe('persist:secure-card-checkout');
    const slices = Object.keys(JSON.parse(value) as Record<string, unknown>);
    expect(slices).toContain('cart');
    expect(slices).toContain('checkout');
    expect(slices).not.toContain('products');
  });
});
