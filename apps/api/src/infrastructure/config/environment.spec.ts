import { loadEnvironment } from './environment';

const validEnvironment = {
  DATABASE_URL: 'postgresql://user:pass@localhost:5432/checkout',
  PAYMENT_API_URL: 'https://gateway.test/v1',
  PAYMENT_PUBLIC_KEY: 'pub_test',
  PAYMENT_PRIVATE_KEY: 'prv_test',
  PAYMENT_INTEGRITY_SECRET: 'integrity',
  PAYMENT_EVENTS_SECRET: 'events',
};

describe('loadEnvironment', () => {
  it('accepts a complete environment', () => {
    expect(loadEnvironment(validEnvironment)).toMatchObject(validEnvironment);
  });

  it('applies defaults for the optional settings', () => {
    const environment = loadEnvironment(validEnvironment);

    expect(environment.NODE_ENV).toBe('development');
    expect(environment.PORT).toBe(3000);
    expect(environment.GATEWAY_TIMEOUT_MS).toBe(10_000);
    expect(environment.CORS_ORIGINS).toBe('*');
  });

  it('coerces numeric settings from their string form', () => {
    const environment = loadEnvironment({
      ...validEnvironment,
      PORT: '8080',
      GATEWAY_TIMEOUT_MS: '2500',
    });

    expect(environment.PORT).toBe(8080);
    expect(environment.GATEWAY_TIMEOUT_MS).toBe(2500);
  });

  // Booting without the integrity secret would surface as every single charge
  // being rejected by the gateway, hours later and far from the cause.
  it.each([
    'DATABASE_URL',
    'PAYMENT_API_URL',
    'PAYMENT_PUBLIC_KEY',
    'PAYMENT_PRIVATE_KEY',
    'PAYMENT_INTEGRITY_SECRET',
    'PAYMENT_EVENTS_SECRET',
  ])('refuses to boot without %s', (key) => {
    const incomplete = { ...validEnvironment };
    delete incomplete[key as keyof typeof incomplete];

    expect(() => loadEnvironment(incomplete)).toThrow(
      /Invalid environment configuration/,
    );
  });

  it('names the offending variable in the failure', () => {
    expect(() =>
      loadEnvironment({ ...validEnvironment, PAYMENT_API_URL: 'not-a-url' }),
    ).toThrow(/PAYMENT_API_URL/);
  });

  it.each([
    ['a non-numeric port', { PORT: 'abc' }],
    ['a negative port', { PORT: '-1' }],
    ['an unknown NODE_ENV', { NODE_ENV: 'staging' }],
    ['an empty private key', { PAYMENT_PRIVATE_KEY: '' }],
  ])('rejects %s', (_label, override) => {
    expect(() => loadEnvironment({ ...validEnvironment, ...override })).toThrow(
      /Invalid environment configuration/,
    );
  });
});
