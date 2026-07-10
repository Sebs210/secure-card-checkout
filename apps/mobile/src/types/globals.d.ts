/**
 * React Native does not declare Web Crypto, because it does not ship it. The
 * `react-native-get-random-values` import in index.js installs
 * `crypto.getRandomValues` at runtime; this tells TypeScript the same story.
 *
 * Only `getRandomValues` is declared: nothing else of the Web Crypto API is
 * actually there, and pretending otherwise would let a `crypto.subtle` call
 * typecheck and then explode on device.
 */
declare global {
  // eslint-disable-next-line no-var
  var crypto: {
    getRandomValues<T extends ArrayBufferView>(array: T): T;
  };
}

export {};
