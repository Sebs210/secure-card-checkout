import * as Keychain from 'react-native-keychain';
import { getOrCreateStateKey, resetStateKeyCache } from './secure-key';

const keychain = Keychain as unknown as {
  __vault: Map<string, unknown>;
  setGenericPassword: jest.Mock;
  getGenericPassword: jest.Mock;
};

describe('getOrCreateStateKey', () => {
  beforeEach(() => {
    keychain.__vault.clear();
    resetStateKeyCache();
  });

  it('generates a 256-bit key on first launch', async () => {
    const key = await getOrCreateStateKey();

    expect(key).toMatch(/^[0-9a-f]{64}$/);
  });

  it('stores the key in the Keychain, never in AsyncStorage', async () => {
    await getOrCreateStateKey();

    expect(keychain.setGenericPassword).toHaveBeenCalledWith(
      'state-key',
      expect.stringMatching(/^[0-9a-f]{64}$/),
      expect.objectContaining({
        service: 'secure-card-checkout.state-key',
        accessible: 'WhenUnlockedThisDeviceOnly',
      }),
    );
  });

  // A new key on every launch would make the persisted state unreadable, which
  // would silently defeat the whole point of persisting it.
  it('returns the same key on a later launch', async () => {
    const first = await getOrCreateStateKey();
    resetStateKeyCache();
    const second = await getOrCreateStateKey();

    expect(second).toBe(first);
    expect(keychain.setGenericPassword).toHaveBeenCalledTimes(1);
  });

  it('caches the key rather than hitting the Keychain on every call', async () => {
    await getOrCreateStateKey();
    await getOrCreateStateKey();

    expect(keychain.getGenericPassword).toHaveBeenCalledTimes(1);
  });

  it('generates a different key for a different install', async () => {
    const first = await getOrCreateStateKey();
    keychain.__vault.clear();
    resetStateKeyCache();
    const second = await getOrCreateStateKey();

    expect(second).not.toBe(first);
  });

  it('surfaces a Keychain failure instead of falling back to a weak key', async () => {
    keychain.getGenericPassword.mockRejectedValueOnce(
      new Error('Keystore locked'),
    );

    await expect(getOrCreateStateKey()).rejects.toThrow('Keystore locked');
  });
});
