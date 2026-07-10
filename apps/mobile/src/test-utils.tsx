import { configureStore } from '@reduxjs/toolkit';
import { render, type RenderOptions } from '@testing-library/react-native';
import React from 'react';
import { Provider } from 'react-redux';
import { rootReducer, type RootState } from './app/store';
import type { Payment, Product } from './domain/models';

/**
 * Renders with a real (unpersisted) store, so components are exercised through
 * the same reducers and selectors the app uses. A mocked store would let a
 * broken selector pass.
 *
 * Awaited because `render` is asynchronous in Testing Library v14: React 19's
 * concurrent root means the tree is not committed when the call returns.
 */
export async function renderWithStore(
  ui: React.ReactElement,
  preloadedState: Partial<RootState> = {},
  options?: RenderOptions,
) {
  const store = configureStore({
    reducer: rootReducer,
    preloadedState: preloadedState as RootState,
    middleware: getDefault => getDefault({ serializableCheck: false }),
  });

  const result = await render(<Provider store={store}>{ui}</Provider>, options);
  return { ...result, store };
}

export const aProduct = (overrides: Partial<Product> = {}): Product => ({
  id: 'prod_keyboard',
  sku: 'KBD-001',
  name: 'Mechanical Keyboard',
  description: 'Hot-swappable switches, 75% layout.',
  imageUrl: 'keyboard',
  priceInCents: 42_990_000,
  availableStock: 12,
  isSoldOut: false,
  ...overrides,
});

export const aPayment = (overrides: Partial<Payment> = {}): Payment => ({
  id: 'txn_1',
  reference: 'SCC-REF-1',
  status: 'APPROVED',
  statusMessage: null,
  subtotalInCents: 42_990_000,
  baseFeeInCents: 150_000,
  deliveryFeeInCents: 0,
  totalInCents: 43_140_000,
  currency: 'COP',
  cardBrand: 'VISA',
  cardLastFour: '4242',
  installments: 1,
  createdAt: '2026-07-10T12:00:00.000Z',
  finalizedAt: '2026-07-10T12:00:05.000Z',
  ...overrides,
});

export const aQuote = (overrides = {}) => ({
  subtotalInCents: 42_990_000,
  baseFeeInCents: 150_000,
  deliveryFeeInCents: 800_000,
  totalInCents: 43_940_000,
  currency: 'COP',
  ...overrides,
});
