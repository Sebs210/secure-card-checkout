import * as Keychain from 'react-native-keychain';

const KEYCHAIN_SERVICE = 'secure-card-checkout.state-key';
const KEY_BYTES = 32; // AES-256

/**
 * The AES key that encrypts the persisted Redux state.
 *
 * It is generated once on first launch and stored in the Android Keystore /
 * iOS Keychain, so it never appears in the bundle, in source control, or in
 * AsyncStorage. Reading it requires the device to be unlocked at least once
 * since boot.
 */
let cachedKey: string | null = null;

/**
 * React Native ships no Web Crypto, so `globalThis.crypto` only exists because
 * `react-native-get-random-values` is imported in index.js. It is backed by
 * Android's SecureRandom and iOS's SecRandomCopyBytes. Without it this would
 * throw, which is the correct failure: a key from Math.random is guessable.
 */
function randomHex(byteLength: number): string {
  const bytes = new Uint8Array(byteLength);
  globalThis.crypto.getRandomValues(bytes);
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}

export async function getOrCreateStateKey(): Promise<string> {
  if (cachedKey) {
    return cachedKey;
  }

  const existing = await Keychain.getGenericPassword({
    service: KEYCHAIN_SERVICE,
  });
  if (existing && existing.password) {
    cachedKey = existing.password;
    return cachedKey;
  }

  const key = randomHex(KEY_BYTES);
  await Keychain.setGenericPassword('state-key', key, {
    service: KEYCHAIN_SERVICE,
    accessible: Keychain.ACCESSIBLE.WHEN_UNLOCKED_THIS_DEVICE_ONLY,
  });
  cachedKey = key;
  return key;
}

/** Test seam. Also used to force a re-read after the key is rotated. */
export function resetStateKeyCache(): void {
  cachedKey = null;
}
