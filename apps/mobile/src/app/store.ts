import AsyncStorage from '@react-native-async-storage/async-storage';
import { combineReducers, configureStore } from '@reduxjs/toolkit';
import {
  FLUSH,
  PAUSE,
  PERSIST,
  PURGE,
  REGISTER,
  REHYDRATE,
  persistReducer,
  persistStore,
} from 'redux-persist';
import { cartReducer } from '../features/cart/cart.slice';
import { checkoutReducer } from '../features/checkout/checkout.slice';
import { productsReducer } from '../features/products/products.slice';
import { createEncryptTransform } from './encrypt-transform';
import { checkoutPersistTransform } from './persist-checkout';

export const rootReducer = combineReducers({
  products: productsReducer,
  cart: cartReducer,
  checkout: checkoutReducer,
});

export type RootState = ReturnType<typeof rootReducer>;

export function buildStore(encryptionKey: string) {
  const persistedReducer = persistReducer<RootState>(
    {
      key: 'secure-card-checkout',
      version: 1,
      storage: AsyncStorage,
      // `products` is a cache of a public endpoint; re-fetching it on launch is
      // cheaper and always fresher than restoring it. `cart` and `checkout` are
      // what the user would hate to lose, and `checkout` is what must be
      // encrypted: it carries the transaction reference, the amounts and the
      // card's brand and last four digits.
      whitelist: ['cart', 'checkout'],
      // Order matters: narrow the checkout slice first, then encrypt whatever
      // survives. Transforms run left to right on the way in.
      transforms: [checkoutPersistTransform, createEncryptTransform(encryptionKey)],
    },
    rootReducer,
  );

  const store = configureStore({
    reducer: persistedReducer,
    middleware: getDefaultMiddleware =>
      getDefaultMiddleware({
        serializableCheck: {
          // redux-persist dispatches these with non-serializable payloads.
          ignoredActions: [FLUSH, REHYDRATE, PAUSE, PERSIST, PURGE, REGISTER],
        },
      }),
  });

  return { store, persistor: persistStore(store) };
}

export type AppStore = ReturnType<typeof buildStore>['store'];
export type AppDispatch = AppStore['dispatch'];
