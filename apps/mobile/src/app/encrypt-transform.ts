import AES from 'crypto-js/aes';
import Utf8 from 'crypto-js/enc-utf8';
import type { Transform } from 'redux-persist';

/**
 * Encrypts each persisted slice with AES-256-CBC before it reaches AsyncStorage.
 *
 * AsyncStorage is a plaintext SQLite file, readable by anyone with a rooted
 * device or an adb backup. The transaction data the test asks us to persist —
 * reference, amounts, card brand and last four digits — has no business sitting
 * there in the clear.
 *
 * crypto-js is pure JavaScript, so the key never leaves the JS heap. That is an
 * accepted limitation: an attacker who can already read process memory has won
 * regardless. The key itself lives in the Android Keystore (see secure-key.ts).
 */
export function createEncryptTransform(
  secretKey: string,
): Transform<unknown, string> {
  if (!secretKey) {
    throw new Error('Refusing to persist state without an encryption key');
  }

  return {
    in: (state: unknown): string =>
      AES.encrypt(JSON.stringify(state ?? null), secretKey).toString(),

    out: (raw: unknown): unknown => {
      if (typeof raw !== 'string' || raw.length === 0) {
        return undefined;
      }
      try {
        const plaintext = AES.decrypt(raw, secretKey).toString(Utf8);
        if (!plaintext) {
          return undefined;
        }
        return JSON.parse(plaintext) as unknown;
      } catch {
        // A rotated key, a corrupted file, or a tampered payload. Dropping the
        // slice makes the app start fresh; throwing here would brick it on
        // every launch, and "crashes are not allowed".
        return undefined;
      }
    },

    // Applied per slice; the state reconciler merges what survives.
    config: {},
  } as Transform<unknown, string>;
}
