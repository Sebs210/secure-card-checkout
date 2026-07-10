import { createHash } from 'node:crypto';
import {
  GatewayEventVerificationError,
  GatewayRejectedError,
  GatewayUnavailableError,
  UnknownGatewayStatusError,
} from '../../application/application.error';
import { TransactionStatus } from '../../domain/payment/transaction-status';
import {
  HttpCardGatewayAdapter,
  HttpCardGatewayOptions,
} from './http-card-gateway.adapter';
import { GatewayEventEnvelope, SignatureService } from './signature.service';

const OPTIONS: HttpCardGatewayOptions = {
  baseUrl: 'https://gateway.test/v1',
  publicKey: 'pub_test_key',
  privateKey: 'prv_test_key',
  timeoutMs: 5_000,
};
const INTEGRITY_SECRET = 'integrity_secret';
const EVENTS_SECRET = 'events_secret';

const jsonResponse = (status: number, body: unknown): Response =>
  ({
    ok: status >= 200 && status < 300,
    status,
    json: async () => body,
  }) as Response;

describe('HttpCardGatewayAdapter', () => {
  let fetchMock: jest.MockedFunction<typeof fetch>;
  let signatures: SignatureService;
  let adapter: HttpCardGatewayAdapter;

  const chargeRequest = {
    reference: 'REF-1',
    amountInCents: 20_150_000,
    customerEmail: 'buyer@example.com',
    cardToken: 'tok_test_1',
    installments: 1,
    acceptanceToken: 'acceptance_jwt',
    personalDataAuthToken: 'personal_data_jwt',
  };

  const lastRequestBody = (): Record<string, unknown> =>
    JSON.parse(fetchMock.mock.calls[0][1]?.body as string) as Record<
      string,
      unknown
    >;

  beforeEach(() => {
    fetchMock = jest.fn() as jest.MockedFunction<typeof fetch>;
    signatures = new SignatureService(INTEGRITY_SECRET, EVENTS_SECRET);
    adapter = new HttpCardGatewayAdapter(OPTIONS, signatures, fetchMock);
  });

  describe('getClientConfiguration', () => {
    it('exposes the tokenization endpoint and the public key', () => {
      expect(adapter.getClientConfiguration()).toEqual({
        tokenizationUrl: 'https://gateway.test/v1/tokens/cards',
        publicKey: 'pub_test_key',
      });
    });

    it('never exposes the private key', () => {
      expect(JSON.stringify(adapter.getClientConfiguration())).not.toContain(
        'prv_test_key',
      );
    });
  });

  describe('fetchAcceptanceTokens', () => {
    const merchantBody = {
      data: {
        presigned_acceptance: {
          acceptance_token: 'acceptance_jwt',
          permalink: 'https://gateway.test/terms.pdf',
        },
        presigned_personal_data_auth: {
          acceptance_token: 'personal_data_jwt',
          permalink: 'https://gateway.test/personal-data.pdf',
        },
      },
    };

    it('reads both tokens from the merchant endpoint', async () => {
      fetchMock.mockResolvedValue(jsonResponse(200, merchantBody));

      await expect(adapter.fetchAcceptanceTokens()).resolves.toEqual({
        acceptanceToken: 'acceptance_jwt',
        termsPermalink: 'https://gateway.test/terms.pdf',
        personalDataAuthToken: 'personal_data_jwt',
        personalDataPermalink: 'https://gateway.test/personal-data.pdf',
      });
    });

    it('addresses the merchant by public key and sends no Authorization header', async () => {
      fetchMock.mockResolvedValue(jsonResponse(200, merchantBody));

      await adapter.fetchAcceptanceTokens();

      const [url, init] = fetchMock.mock.calls[0];
      expect(url).toBe('https://gateway.test/v1/merchants/pub_test_key');
      expect(
        (init?.headers as Record<string, string>).Authorization,
      ).toBeUndefined();
    });

    it('treats a response missing the tokens as an outage', async () => {
      fetchMock.mockResolvedValue(jsonResponse(200, { data: {} }));

      await expect(adapter.fetchAcceptanceTokens()).rejects.toThrow(
        GatewayUnavailableError,
      );
    });
  });

  describe('charge', () => {
    const pendingBody = {
      data: { id: 'gw_1', status: 'PENDING', status_message: null },
    };

    it('authorises with the private key', async () => {
      fetchMock.mockResolvedValue(jsonResponse(201, pendingBody));

      await adapter.charge(chargeRequest);

      const init = fetchMock.mock.calls[0][1];
      expect((init?.headers as Record<string, string>).Authorization).toBe(
        'Bearer prv_test_key',
      );
      expect(init?.method).toBe('POST');
    });

    it('signs the exact amount and reference it sends', async () => {
      fetchMock.mockResolvedValue(jsonResponse(201, pendingBody));

      await adapter.charge(chargeRequest);

      const body = lastRequestBody();
      expect(body.amount_in_cents).toBe(20_150_000);
      expect(body.reference).toBe('REF-1');
      expect(body.signature).toBe(
        createHash('sha256')
          .update(`REF-120150000COP${INTEGRITY_SECRET}`)
          .digest('hex'),
      );
    });

    it('sends the card token and acceptance tokens', async () => {
      fetchMock.mockResolvedValue(jsonResponse(201, pendingBody));

      await adapter.charge(chargeRequest);

      expect(lastRequestBody()).toMatchObject({
        currency: 'COP',
        customer_email: 'buyer@example.com',
        acceptance_token: 'acceptance_jwt',
        accept_personal_auth: 'personal_data_jwt',
        payment_method: { type: 'CARD', token: 'tok_test_1', installments: 1 },
      });
    });

    it('maps the response to a gateway transaction', async () => {
      fetchMock.mockResolvedValue(jsonResponse(201, pendingBody));

      await expect(adapter.charge(chargeRequest)).resolves.toEqual({
        id: 'gw_1',
        status: TransactionStatus.PENDING,
        statusMessage: null,
      });
    });

    it('carries the status message through', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(201, {
          data: { id: 'gw_1', status: 'DECLINED', status_message: 'No funds' },
        }),
      );

      await expect(adapter.charge(chargeRequest)).resolves.toMatchObject({
        status: TransactionStatus.DECLINED,
        statusMessage: 'No funds',
      });
    });
  });

  // The distinction decides whether the stock is released or held. Getting it
  // wrong either oversells or strands inventory.
  describe('error classification', () => {
    it.each([400, 401, 403, 404, 422])(
      'treats HTTP %i as a definitive rejection',
      async (status) => {
        fetchMock.mockResolvedValue(
          jsonResponse(status, { error: { reason: 'Invalid token' } }),
        );

        await expect(adapter.charge(chargeRequest)).rejects.toThrow(
          GatewayRejectedError,
        );
      },
    );

    it('surfaces the provider’s reason on a rejection', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(422, { error: { reason: 'Invalid card token' } }),
      );

      await expect(adapter.charge(chargeRequest)).rejects.toThrow(
        'Invalid card token',
      );
    });

    it('falls back to the error type when no reason is given', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(422, { error: { type: 'INPUT_VALIDATION_ERROR' } }),
      );

      await expect(adapter.charge(chargeRequest)).rejects.toThrow(
        'INPUT_VALIDATION_ERROR',
      );
    });

    it.each([429, 500, 502, 503])(
      'treats HTTP %i as an indeterminate outage',
      async (status) => {
        fetchMock.mockResolvedValue(jsonResponse(status, {}));

        await expect(adapter.charge(chargeRequest)).rejects.toThrow(
          GatewayUnavailableError,
        );
      },
    );

    it('treats a network failure as an indeterminate outage', async () => {
      fetchMock.mockRejectedValue(new Error('socket hang up'));

      await expect(adapter.charge(chargeRequest)).rejects.toThrow(
        GatewayUnavailableError,
      );
    });

    it('names a timeout for what it is', async () => {
      const timeout = new Error('The operation was aborted');
      timeout.name = 'TimeoutError';
      fetchMock.mockRejectedValue(timeout);

      await expect(adapter.charge(chargeRequest)).rejects.toThrow(
        /request timed out/,
      );
    });

    it('treats an unparseable body as an outage', async () => {
      fetchMock.mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => {
          throw new SyntaxError('Unexpected token <');
        },
      } as unknown as Response);

      await expect(adapter.charge(chargeRequest)).rejects.toThrow(
        GatewayUnavailableError,
      );
    });

    it('treats a transaction without an id as an outage', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(201, { data: { status: 'PENDING' } }),
      );

      await expect(adapter.charge(chargeRequest)).rejects.toThrow(
        GatewayUnavailableError,
      );
    });

    // Coercing an unrecognised status into a terminal one could ship goods for
    // a payment that never settled.
    it('refuses to interpret a status it does not know', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(201, { data: { id: 'gw_1', status: 'SETTLED' } }),
      );

      await expect(adapter.charge(chargeRequest)).rejects.toThrow(
        UnknownGatewayStatusError,
      );
    });

    it('sets an abort signal so a hung gateway cannot hang the request', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(201, { data: { id: 'gw_1', status: 'PENDING' } }),
      );

      await adapter.charge(chargeRequest);

      expect(fetchMock.mock.calls[0][1]?.signal).toBeInstanceOf(AbortSignal);
    });
  });

  describe('fetchTransaction', () => {
    it('reads the remote transaction by id', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, {
          data: { id: 'gw_1', status: 'APPROVED', status_message: 'ok' },
        }),
      );

      await expect(adapter.fetchTransaction('gw_1')).resolves.toEqual({
        id: 'gw_1',
        status: TransactionStatus.APPROVED,
        statusMessage: 'ok',
      });
      expect(fetchMock.mock.calls[0][0]).toBe(
        'https://gateway.test/v1/transactions/gw_1',
      );
    });

    it('escapes the id it puts in the path', async () => {
      fetchMock.mockResolvedValue(
        jsonResponse(200, { data: { id: 'a/b', status: 'PENDING' } }),
      );

      await adapter.fetchTransaction('a/b');

      expect(fetchMock.mock.calls[0][0]).toBe(
        'https://gateway.test/v1/transactions/a%2Fb',
      );
    });
  });

  describe('verifyAndParseEvent', () => {
    const signedEvent = (
      transaction: Record<string, unknown>,
    ): GatewayEventEnvelope => {
      const event: GatewayEventEnvelope = {
        data: { transaction },
        timestamp: 1530291411,
        signature: {
          properties: ['transaction.id', 'transaction.status'],
          checksum: '',
        },
      };
      event.signature.checksum = createHash('sha256')
        .update(signatures.buildEventChecksumPayload(event))
        .digest('hex');
      return event;
    };

    it('parses a correctly signed event', () => {
      const event = signedEvent({
        id: 'gw_1',
        status: 'APPROVED',
        status_message: 'Transaction approved',
      });

      expect(adapter.verifyAndParseEvent(event)).toEqual({
        gatewayTransactionId: 'gw_1',
        status: TransactionStatus.APPROVED,
        statusMessage: 'Transaction approved',
      });
    });

    it('rejects an event whose checksum does not match', () => {
      const event = signedEvent({ id: 'gw_1', status: 'APPROVED' });
      event.signature.checksum = 'f'.repeat(64);

      expect(() => adapter.verifyAndParseEvent(event)).toThrow(
        GatewayEventVerificationError,
      );
    });

    it('rejects an event whose payload was tampered with after signing', () => {
      const event = signedEvent({ id: 'gw_1', status: 'DECLINED' });
      (event.data as { transaction: { status: string } }).transaction.status =
        'APPROVED';

      expect(() => adapter.verifyAndParseEvent(event)).toThrow(
        GatewayEventVerificationError,
      );
    });

    it.each([
      ['null', null],
      ['a string', 'nope'],
      ['a missing timestamp', { data: {}, signature: { properties: [] } }],
      ['missing properties', { data: {}, timestamp: 1, signature: {} }],
    ])('rejects a malformed envelope: %s', (_label, payload) => {
      expect(() => adapter.verifyAndParseEvent(payload)).toThrow(
        GatewayEventVerificationError,
      );
    });

    it('rejects a signed event that carries no transaction', () => {
      const event: GatewayEventEnvelope = {
        data: { other: {} },
        timestamp: 1,
        signature: { properties: [], checksum: '' },
      };
      event.signature.checksum = createHash('sha256')
        .update(signatures.buildEventChecksumPayload(event))
        .digest('hex');

      expect(() => adapter.verifyAndParseEvent(event)).toThrow(
        GatewayEventVerificationError,
      );
    });
  });
});
