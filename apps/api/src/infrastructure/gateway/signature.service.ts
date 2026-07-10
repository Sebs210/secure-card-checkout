import { createHash, timingSafeEqual } from 'node:crypto';

export interface GatewayEventEnvelope {
  data: unknown;
  timestamp: number;
  signature: {
    properties: string[];
    checksum: string;
  };
}

/**
 * The two SHA-256 constructions the gateway relies on.
 *
 * Both are plain concatenations with no separators, so an off-by-one in field
 * order silently produces a valid-looking but wrong digest. That is why the
 * outbound one is pinned to the vector published in the gateway's docs.
 */
export class SignatureService {
  constructor(
    private readonly integritySecret: string,
    private readonly eventsSecret: string,
  ) {}

  /**
   * Proves to the gateway that the amount and reference were not tampered with
   * in transit. Concatenation order is fixed by the provider:
   *
   *     reference + amountInCents + currency [+ expirationTime] + secret
   */
  integritySignature(
    reference: string,
    amountInCents: number,
    currency: string,
    expirationTime?: string,
  ): string {
    const payload = [
      reference,
      String(amountInCents),
      currency,
      ...(expirationTime ? [expirationTime] : []),
      this.integritySecret,
    ].join('');

    return createHash('sha256').update(payload, 'utf8').digest('hex');
  }

  /**
   * Rebuilds the string an inbound event's checksum was computed over.
   *
   * `signature.properties` is authoritative for both which fields participate
   * and in what order — never hardcode the field list, the gateway is free to
   * change it per event type.
   */
  buildEventChecksumPayload(event: GatewayEventEnvelope): string {
    const values = event.signature.properties.map((path) =>
      resolvePath(event.data, path),
    );
    return [...values, String(event.timestamp), this.eventsSecret].join('');
  }

  verifyEventChecksum(event: GatewayEventEnvelope): boolean {
    const expected = createHash('sha256')
      .update(this.buildEventChecksumPayload(event), 'utf8')
      .digest('hex');

    return safeEquals(expected, event.signature.checksum ?? '');
  }
}

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Resolves a dotted path such as `transaction.amount_in_cents`.
 *
 * A missing segment yields an empty string rather than "undefined": the
 * checksum then simply fails to match, instead of authenticating an event whose
 * payload was reshaped.
 */
function resolvePath(root: unknown, path: string): string {
  let current: unknown = root;

  for (const segment of path.split('.')) {
    if (FORBIDDEN_KEYS.has(segment)) {
      return '';
    }
    if (current === null || typeof current !== 'object') {
      return '';
    }
    if (!Object.prototype.hasOwnProperty.call(current, segment)) {
      return '';
    }
    current = (current as Record<string, unknown>)[segment];
  }

  // Only primitives are signable. An object would stringify to the constant
  // "[object Object]", so every event carrying one at that path would hash
  // identically — a hole an attacker could steer a payload into.
  switch (typeof current) {
    case 'string':
      return current;
    case 'number':
    case 'boolean':
    case 'bigint':
      return String(current);
    default:
      return '';
  }
}

/** Constant-time comparison, so a mismatch leaks no timing information. */
function safeEquals(expected: string, actual: string): boolean {
  const expectedBuffer = Buffer.from(expected.toLowerCase(), 'utf8');
  const actualBuffer = Buffer.from(actual.toLowerCase(), 'utf8');

  if (expectedBuffer.length !== actualBuffer.length) {
    return false;
  }
  return timingSafeEqual(expectedBuffer, actualBuffer);
}
