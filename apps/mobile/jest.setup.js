/* eslint-env jest, node */
/* global globalThis */

// React Native has no Web Crypto; the app polyfills it in index.js, and the
// tests need the same guarantee. Node's implementation is a real CSPRNG.
const { webcrypto } = require('node:crypto');

if (!globalThis.crypto) {
  globalThis.crypto = webcrypto;
}

jest.mock('react-native-get-random-values', () => ({}));

// v3 no longer ships `jest/async-storage-mock`, so here is an in-memory stand-in
// with the surface redux-persist actually uses.
jest.mock('@react-native-async-storage/async-storage', () => {
  const store = new Map();
  return {
    __esModule: true,
    default: {
      getItem: jest.fn(async (key) => (store.has(key) ? store.get(key) : null)),
      setItem: jest.fn(async (key, value) => {
        store.set(key, value);
      }),
      removeItem: jest.fn(async (key) => {
        store.delete(key);
      }),
      getAllKeys: jest.fn(async () => [...store.keys()]),
      clear: jest.fn(async () => store.clear()),
      multiGet: jest.fn(async (keys) => keys.map((key) => [key, store.get(key) ?? null])),
      multiSet: jest.fn(async (pairs) => {
        pairs.forEach(([key, value]) => store.set(key, value));
      }),
      multiRemove: jest.fn(async (keys) => {
        keys.forEach((key) => store.delete(key));
      }),
    },
  };
});

// Backed by the Android Keystore on a device; here it is just an in-memory map.
jest.mock('react-native-keychain', () => {
  const vault = new Map();
  return {
    ACCESSIBLE: { WHEN_UNLOCKED_THIS_DEVICE_ONLY: 'WhenUnlockedThisDeviceOnly' },
    setGenericPassword: jest.fn(async (username, password, options) => {
      vault.set(options.service, { username, password });
      return true;
    }),
    getGenericPassword: jest.fn(async (options) => vault.get(options.service) ?? false),
    resetGenericPassword: jest.fn(async (options) => vault.delete(options.service)),
    __vault: vault,
  };
});

jest.mock('react-native-safe-area-context', () => {
  const inset = { top: 0, right: 0, bottom: 0, left: 0 };
  const React = require('react');
  return {
    SafeAreaProvider: ({ children }) => children,
    SafeAreaView: ({ children }) => children,
    useSafeAreaInsets: () => inset,
    useSafeAreaFrame: () => ({ x: 0, y: 0, width: 375, height: 667 }),
    initialWindowMetrics: { insets: inset, frame: { x: 0, y: 0, width: 375, height: 667 } },
    SafeAreaInsetsContext: React.createContext(inset),
  };
});
