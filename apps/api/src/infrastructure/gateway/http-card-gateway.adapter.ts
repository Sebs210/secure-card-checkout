import {
  GatewayRejectedError,
  GatewayUnavailableError,
  GatewayEventVerificationError,
  UnknownGatewayStatusError,
} from '../../application/application.error';
import {
  GatewayAcceptanceTokens,
  GatewayChargeRequest,
  GatewayClientConfiguration,
  GatewayEvent,
  GatewayTransaction,
  PaymentGateway,
} from '../../application/ports/payment-gateway.port';
import { isKnownStatus } from '../../domain/payment/transaction-status';
import { GatewayEventEnvelope, SignatureService } from './signature.service';

export interface HttpCardGatewayOptions {
  baseUrl: string;
  publicKey: string;
  privateKey: string;
  timeoutMs: number;
}

type Fetch = typeof globalThis.fetch;

/**
 * Talks to the payment provider over HTTP.
 *
 * The only class in the codebase that knows the provider exists. Everything
 * above it speaks {@link PaymentGateway}.
 */
export class HttpCardGatewayAdapter implements PaymentGateway {
  constructor(
    private readonly options: HttpCardGatewayOptions,
    private readonly signatures: SignatureService,
    private readonly fetchFn: Fetch = globalThis.fetch,
  ) {}

  getClientConfiguration(): GatewayClientConfiguration {
    return {
      tokenizationUrl: `${this.options.baseUrl}/tokens/cards`,
      publicKey: this.options.publicKey,
    };
  }

  async fetchAcceptanceTokens(): Promise<GatewayAcceptanceTokens> {
    const body = await this.request<{
      data: {
        presigned_acceptance: { acceptance_token: string; permalink: string };
        presigned_personal_data_auth: {
          acceptance_token: string;
          permalink: string;
        };
      };
    }>(`/merchants/${this.options.publicKey}`, { method: 'GET' });

    const acceptance = body.data?.presigned_acceptance;
    const personalData = body.data?.presigned_personal_data_auth;
    if (!acceptance?.acceptance_token || !personalData?.acceptance_token) {
      throw new GatewayUnavailableError(
        'Merchant response did not include the acceptance tokens',
      );
    }

    return {
      acceptanceToken: acceptance.acceptance_token,
      termsPermalink: acceptance.permalink,
      personalDataAuthToken: personalData.acceptance_token,
      personalDataPermalink: personalData.permalink,
    };
  }

  async charge(request: GatewayChargeRequest): Promise<GatewayTransaction> {
    const currency = 'COP';
    const body = await this.request<{ data: GatewayTransactionPayload }>(
      '/transactions',
      {
        method: 'POST',
        authorization: this.options.privateKey,
        body: {
          amount_in_cents: request.amountInCents,
          currency,
          customer_email: request.customerEmail,
          reference: request.reference,
          acceptance_token: request.acceptanceToken,
          accept_personal_auth: request.personalDataAuthToken,
          signature: this.signatures.integritySignature(
            request.reference,
            request.amountInCents,
            currency,
          ),
          payment_method: {
            type: 'CARD',
            token: request.cardToken,
            installments: request.installments,
          },
        },
      },
    );

    return toGatewayTransaction(body.data);
  }

  async fetchTransaction(
    gatewayTransactionId: string,
  ): Promise<GatewayTransaction> {
    const body = await this.request<{ data: GatewayTransactionPayload }>(
      `/transactions/${encodeURIComponent(gatewayTransactionId)}`,
      { method: 'GET', authorization: this.options.privateKey },
    );

    return toGatewayTransaction(body.data);
  }

  verifyAndParseEvent(rawEvent: unknown): GatewayEvent {
    const envelope = asEventEnvelope(rawEvent);
    if (!this.signatures.verifyEventChecksum(envelope)) {
      throw new GatewayEventVerificationError(
        'Event checksum does not match the expected signature',
      );
    }

    const transaction = (
      envelope.data as { transaction?: GatewayTransactionPayload }
    ).transaction;
    if (!transaction?.id) {
      throw new GatewayEventVerificationError(
        'Verified event carried no transaction',
      );
    }

    const parsed = toGatewayTransaction(transaction);
    return {
      gatewayTransactionId: parsed.id,
      status: parsed.status,
      statusMessage: parsed.statusMessage,
    };
  }

  private async request<T>(
    path: string,
    init: {
      method: 'GET' | 'POST';
      authorization?: string;
      body?: unknown;
    },
  ): Promise<T> {
    const url = `${this.options.baseUrl}${path}`;

    let response: Response;
    try {
      response = await this.fetchFn(url, {
        method: init.method,
        headers: {
          'Content-Type': 'application/json',
          ...(init.authorization
            ? { Authorization: `Bearer ${init.authorization}` }
            : {}),
        },
        body: init.body ? JSON.stringify(init.body) : undefined,
        signal: AbortSignal.timeout(this.options.timeoutMs),
      });
    } catch (cause) {
      // Timeout, DNS failure, socket reset: the charge may or may not exist.
      throw new GatewayUnavailableError(
        `Could not reach the payment gateway: ${describe(cause)}`,
        cause,
      );
    }

    const payload: unknown = await response.json().catch(() => null);

    if (!response.ok) {
      throw this.toError(response.status, payload);
    }
    if (payload === null || typeof payload !== 'object') {
      throw new GatewayUnavailableError(
        'Payment gateway returned a malformed response body',
      );
    }
    return payload as T;
  }

  /**
   * A 4xx is a verdict: the request was understood and refused, so no charge
   * exists and the stock can be released. A 429 or 5xx is not a verdict — the
   * charge may have been created — so it must not settle the transaction.
   */
  private toError(status: number, payload: unknown): Error {
    const message = extractErrorMessage(payload) ?? `HTTP ${status}`;

    if (status >= 400 && status < 500 && status !== 429) {
      return new GatewayRejectedError(message, payload);
    }
    return new GatewayUnavailableError(
      `Payment gateway is unavailable (HTTP ${status}): ${message}`,
      payload,
    );
  }
}

interface GatewayTransactionPayload {
  id?: string;
  status?: string;
  status_message?: string | null;
}

function toGatewayTransaction(
  payload: GatewayTransactionPayload | undefined,
): GatewayTransaction {
  if (!payload?.id || !payload.status) {
    throw new GatewayUnavailableError(
      'Payment gateway returned a transaction without an id or status',
    );
  }
  if (!isKnownStatus(payload.status)) {
    // Unknown means unknown: never coerce it into a terminal state.
    throw new UnknownGatewayStatusError(payload.status);
  }

  return {
    id: payload.id,
    status: payload.status,
    statusMessage: payload.status_message ?? null,
  };
}

function asEventEnvelope(rawEvent: unknown): GatewayEventEnvelope {
  if (
    rawEvent === null ||
    typeof rawEvent !== 'object' ||
    typeof (rawEvent as GatewayEventEnvelope).timestamp !== 'number' ||
    typeof (rawEvent as GatewayEventEnvelope).data !== 'object' ||
    !Array.isArray((rawEvent as GatewayEventEnvelope).signature?.properties)
  ) {
    throw new GatewayEventVerificationError('Event payload is malformed');
  }
  return rawEvent as GatewayEventEnvelope;
}

function extractErrorMessage(payload: unknown): string | null {
  if (payload === null || typeof payload !== 'object') {
    return null;
  }
  const error = (payload as { error?: { reason?: string; type?: string } })
    .error;
  if (error?.reason) {
    return error.reason;
  }
  if (error?.type) {
    return error.type;
  }
  const messages = (payload as { messages?: unknown }).messages;
  return messages ? JSON.stringify(messages) : null;
}

function describe(cause: unknown): string {
  if (cause instanceof Error) {
    return cause.name === 'TimeoutError' ? 'request timed out' : cause.message;
  }
  return String(cause);
}
