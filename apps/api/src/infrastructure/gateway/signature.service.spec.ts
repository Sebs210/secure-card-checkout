import { createHash } from 'node:crypto';
import { GatewayEventEnvelope, SignatureService } from './signature.service';

const INTEGRITY_SECRET = 'prod_integrity_Z5mMke9x0k8gpErbDqwrJXMqsI6SFli6';
const EVENTS_SECRET = 'prod_events_OcHnIzeBl5socpwByQ4hA52Em3USQ93Z';

const sha256 = (value: string): string =>
  createHash('sha256').update(value, 'utf8').digest('hex');

describe('SignatureService', () => {
  const service = new SignatureService(INTEGRITY_SECRET, EVENTS_SECRET);

  describe('integritySignature', () => {
    // Pinned to the worked example published by the payment provider. If this
    // ever fails, the concatenation order changed and every charge will be
    // rejected in production.
    it('reproduces the provider’s published vector', () => {
      expect(
        service.integritySignature('sk8-438k4-xmxm392-sn2m', 2_490_000, 'COP'),
      ).toBe(
        '37c8407747e595535433ef8f6a811d853cd943046624a0ec04662b17bbf33bf5',
      );
    });

    it('concatenates reference, amount, currency and secret in that order', () => {
      expect(service.integritySignature('REF-1', 150_000, 'COP')).toBe(
        sha256(`REF-1150000COP${INTEGRITY_SECRET}`),
      );
    });

    it('inserts the expiration time before the secret when given', () => {
      const expiration = '2023-06-09T20:28:50.000Z';
      expect(
        service.integritySignature('REF-1', 150_000, 'COP', expiration),
      ).toBe(sha256(`REF-1150000COP${expiration}${INTEGRITY_SECRET}`));
    });

    it('produces a different signature with and without an expiration time', () => {
      const withoutExpiry = service.integritySignature('REF-1', 150_000, 'COP');
      const withExpiry = service.integritySignature(
        'REF-1',
        150_000,
        'COP',
        '2023-06-09T20:28:50.000Z',
      );
      expect(withExpiry).not.toBe(withoutExpiry);
    });

    it('is lowercase hex', () => {
      expect(service.integritySignature('REF-1', 150_000, 'COP')).toMatch(
        /^[0-9a-f]{64}$/,
      );
    });

    it.each([
      ['reference', 'REF-2', 150_000],
      ['amount', 'REF-1', 150_001],
    ])('changes when the %s changes', (_field, reference, amount) => {
      expect(service.integritySignature(reference, amount, 'COP')).not.toBe(
        service.integritySignature('REF-1', 150_000, 'COP'),
      );
    });
  });

  describe('buildEventChecksumPayload', () => {
    // Values, then the timestamp, then the secret — exactly the string the
    // provider's documentation spells out for this event.
    const documentedEvent: GatewayEventEnvelope = {
      data: {
        transaction: {
          id: '1234-1610641025-49201',
          status: 'APPROVED',
          amount_in_cents: 4_490_000,
        },
      },
      timestamp: 1530291411,
      signature: {
        properties: [
          'transaction.id',
          'transaction.status',
          'transaction.amount_in_cents',
        ],
        checksum: '',
      },
    };

    it('reproduces the string published in the provider’s documentation', () => {
      expect(service.buildEventChecksumPayload(documentedEvent)).toBe(
        `1234-1610641025-49201APPROVED44900001530291411${EVENTS_SECRET}`,
      );
    });

    // NOTE: the provider's docs publish a checksum for the event above that is
    // NOT the SHA-256 of the very string they publish alongside it (their value
    // is 3476DDA5..., the true digest is 5a18ec5e...). We verified this by hand.
    // So the digest is pinned to the value the documented *algorithm* actually
    // yields; using their published checksum would encode their typo as truth.
    it('hashes that string to the digest the algorithm actually yields', () => {
      const event = {
        ...documentedEvent,
        signature: {
          ...documentedEvent.signature,
          checksum: sha256(service.buildEventChecksumPayload(documentedEvent)),
        },
      };
      expect(event.signature.checksum).toBe(
        '5a18ec5e8fdb7df463e9f94774cba8f583ba21bd04a09ceff2ea68a4bc0aefbe',
      );
      expect(service.verifyEventChecksum(event)).toBe(true);
    });

    it('honours the order given in properties rather than a hardcoded one', () => {
      const reordered: GatewayEventEnvelope = {
        ...documentedEvent,
        signature: {
          ...documentedEvent.signature,
          properties: ['transaction.status', 'transaction.id'],
        },
      };
      expect(service.buildEventChecksumPayload(reordered)).toBe(
        `APPROVED1234-1610641025-492011530291411${EVENTS_SECRET}`,
      );
    });

    it.each(['transaction.missing', 'missing.id', 'transaction.id.deeper'])(
      'resolves the unresolvable path %p to an empty string',
      (path) => {
        const event: GatewayEventEnvelope = {
          ...documentedEvent,
          signature: { ...documentedEvent.signature, properties: [path] },
        };
        expect(service.buildEventChecksumPayload(event)).toBe(
          `1530291411${EVENTS_SECRET}`,
        );
      },
    );

    it('refuses to walk the prototype chain', () => {
      const event: GatewayEventEnvelope = {
        ...documentedEvent,
        signature: {
          ...documentedEvent.signature,
          properties: ['__proto__.polluted', 'constructor.name'],
        },
      };
      expect(service.buildEventChecksumPayload(event)).toBe(
        `1530291411${EVENTS_SECRET}`,
      );
    });

    // String({}) is the constant "[object Object]", so signing an object would
    // make every event carrying one at that path hash identically.
    it('refuses to sign a non-primitive value', () => {
      const event: GatewayEventEnvelope = {
        data: { transaction: { id: { nested: 'value' } } },
        timestamp: 1,
        signature: { properties: ['transaction.id'], checksum: '' },
      };
      expect(service.buildEventChecksumPayload(event)).toBe(
        `1${EVENTS_SECRET}`,
      );
    });

    it.each([
      ['a number', 4_490_000, '4490000'],
      ['a boolean', true, 'true'],
    ])('signs %s by its literal rendering', (_label, value, expected) => {
      const event: GatewayEventEnvelope = {
        data: { transaction: { id: value } },
        timestamp: 1,
        signature: { properties: ['transaction.id'], checksum: '' },
      };
      expect(service.buildEventChecksumPayload(event)).toBe(
        `${expected}1${EVENTS_SECRET}`,
      );
    });

    it('renders a null value as an empty string', () => {
      const event: GatewayEventEnvelope = {
        data: { transaction: { id: null } },
        timestamp: 1,
        signature: { properties: ['transaction.id'], checksum: '' },
      };
      expect(service.buildEventChecksumPayload(event)).toBe(
        `1${EVENTS_SECRET}`,
      );
    });
  });

  describe('verifyEventChecksum', () => {
    const eventWith = (checksum: string): GatewayEventEnvelope => ({
      data: { transaction: { id: 'txn_1', status: 'APPROVED' } },
      timestamp: 1530291411,
      signature: {
        properties: ['transaction.id', 'transaction.status'],
        checksum,
      },
    });

    const validChecksum = sha256(`txn_1APPROVED1530291411${EVENTS_SECRET}`);

    it('accepts a correct checksum', () => {
      expect(service.verifyEventChecksum(eventWith(validChecksum))).toBe(true);
    });

    it('accepts an uppercase checksum, which is how it arrives on the wire', () => {
      expect(
        service.verifyEventChecksum(eventWith(validChecksum.toUpperCase())),
      ).toBe(true);
    });

    it('rejects a forged checksum of the same length', () => {
      const forged = 'f'.repeat(64);
      expect(service.verifyEventChecksum(eventWith(forged))).toBe(false);
    });

    it('rejects a checksum of a different length without throwing', () => {
      expect(service.verifyEventChecksum(eventWith('abc'))).toBe(false);
    });

    it('rejects a missing checksum', () => {
      expect(
        service.verifyEventChecksum(eventWith(undefined as unknown as string)),
      ).toBe(false);
    });

    // An attacker who could change the amount without invalidating the checksum
    // would get free goods.
    it('rejects an event whose signed payload was tampered with', () => {
      const event = eventWith(validChecksum);
      (event.data as { transaction: { status: string } }).transaction.status =
        'DECLINED';
      expect(service.verifyEventChecksum(event)).toBe(false);
    });

    it('rejects a checksum computed with a different secret', () => {
      const impostor = new SignatureService(INTEGRITY_SECRET, 'stolen_secret');
      const event = eventWith('');
      event.signature.checksum = sha256(
        impostor.buildEventChecksumPayload(event),
      );
      expect(service.verifyEventChecksum(event)).toBe(false);
    });
  });
});
