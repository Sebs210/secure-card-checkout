import { CryptoIdGenerator } from './crypto-id-generator';
import { SystemClock } from './system-clock';

describe('SystemClock', () => {
  it('returns the current time', () => {
    const before = Date.now();
    const now = new SystemClock().now().getTime();
    expect(now).toBeGreaterThanOrEqual(before);
    expect(now).toBeLessThanOrEqual(Date.now());
  });
});

describe('CryptoIdGenerator', () => {
  const generator = new CryptoIdGenerator();

  it('generates a UUID as an internal id', () => {
    expect(generator.newId()).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/,
    );
  });

  it('prefixes the gateway reference so it is recognisable in the dashboard', () => {
    expect(generator.newReference()).toMatch(/^SCC-[0-9A-F-]{36}$/);
  });

  // The gateway treats a repeated reference as a duplicate charge and rejects it.
  it('never repeats a reference', () => {
    const references = new Set(
      Array.from({ length: 500 }, () => generator.newReference()),
    );
    expect(references.size).toBe(500);
  });

  it('never repeats an id', () => {
    const ids = new Set(Array.from({ length: 500 }, () => generator.newId()));
    expect(ids.size).toBe(500);
  });
});
