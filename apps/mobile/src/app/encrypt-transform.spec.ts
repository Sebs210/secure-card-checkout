import AES from 'crypto-js/aes';
import { createEncryptTransform } from './encrypt-transform';

const KEY = 'a'.repeat(64);
const transform = createEncryptTransform(KEY);

const roundTrip = (value: unknown): unknown =>
  transform.out(transform.in(value, 'checkout', {}), 'checkout', {});

describe('createEncryptTransform', () => {
  it('refuses to build without a key, rather than persisting in the clear', () => {
    expect(() => createEncryptTransform('')).toThrow(
      /without an encryption key/,
    );
  });

  it('round-trips an object', () => {
    const state = { payment: { id: 'txn_1', totalInCents: 43_140_000 } };
    expect(roundTrip(state)).toEqual(state);
  });

  it.each([
    ['null', null],
    ['a number', 42],
    ['a string', 'hello'],
    ['an array', [1, 2, 3]],
    ['a nested object', { a: { b: { c: true } } }],
  ])('round-trips %s', (_label, value) => {
    expect(roundTrip(value)).toEqual(value);
  });

  // AsyncStorage is a plaintext SQLite file; an adb backup would otherwise
  // reveal the transaction reference and the card's last four digits.
  it('produces ciphertext that reveals nothing about the plaintext', () => {
    const ciphertext = transform.in(
      { reference: 'SCC-SECRET-REFERENCE', cardLastFour: '4242' },
      'checkout',
      {},
    );

    expect(typeof ciphertext).toBe('string');
    expect(ciphertext).not.toContain('SCC-SECRET-REFERENCE');
    expect(ciphertext).not.toContain('4242');
    expect(ciphertext).not.toContain('reference');
  });

  // crypto-js prefixes a random salt, so the same input never encrypts alike.
  it('encrypts the same value differently each time', () => {
    const state = { id: 'txn_1' };
    expect(transform.in(state, 'checkout', {})).not.toBe(
      transform.in(state, 'checkout', {}),
    );
  });

  describe('failure modes', () => {
    // Throwing here would brick the app on every launch. "Crashes are not
    // allowed", so a slice that cannot be read is simply dropped.
    it('drops a slice encrypted with a different key', () => {
      const foreign = AES.encrypt(
        JSON.stringify({ id: 'txn_1' }),
        'another-key',
      ).toString();
      expect(transform.out(foreign, 'checkout', {})).toBeUndefined();
    });

    it('drops corrupted ciphertext', () => {
      expect(
        transform.out('not-actually-ciphertext', 'checkout', {}),
      ).toBeUndefined();
    });

    it('drops ciphertext that decrypts to invalid JSON', () => {
      const garbage = AES.encrypt('{ this is not json', KEY).toString();
      expect(transform.out(garbage, 'checkout', {})).toBeUndefined();
    });

    it.each([
      ['an empty string', ''],
      ['a number', 42],
      ['undefined', undefined],
      ['an object', {}],
    ])('drops %s rather than throwing', (_label, raw) => {
      expect(transform.out(raw as string, 'checkout', {})).toBeUndefined();
    });
  });
});
