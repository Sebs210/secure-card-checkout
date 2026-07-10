import { uuidV4 } from './uuid';

const UUID_V4 =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;

describe('uuidV4', () => {
  it('matches the RFC 4122 v4 shape, version and variant bits included', () => {
    expect(uuidV4()).toMatch(UUID_V4);
  });

  // These become Idempotency-Keys. A collision would merge two distinct orders
  // into one charge.
  it('never repeats across ten thousand draws', () => {
    const ids = new Set(Array.from({ length: 10_000 }, uuidV4));
    expect(ids.size).toBe(10_000);
  });

  it('draws from the platform CSPRNG, not Math.random', () => {
    const spy = jest.spyOn(globalThis.crypto, 'getRandomValues');
    uuidV4();
    expect(spy).toHaveBeenCalledWith(expect.any(Uint8Array));
    spy.mockRestore();
  });
});
