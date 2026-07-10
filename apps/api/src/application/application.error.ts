import { DomainError } from '../domain/shared/domain.error';

/**
 * The gateway definitively refused to create the charge (a 4xx: bad token,
 * invalid signature, duplicate reference...).
 *
 * The outcome is known — no money moved — so it is safe to fail the transaction
 * and release the reserved stock immediately.
 */
export class GatewayRejectedError extends DomainError {
  readonly code = 'GATEWAY_REJECTED';

  constructor(
    message: string,
    readonly cause?: unknown,
  ) {
    super(message);
  }
}

/**
 * The gateway could not be reached, timed out, or answered unintelligibly.
 *
 * Crucially the outcome is *unknown*: the charge may well have been created.
 * Releasing the stock here would risk shipping nothing for a payment that later
 * settles APPROVED, so the transaction stays PENDING until reconciled.
 */
export class GatewayUnavailableError extends DomainError {
  readonly code = 'GATEWAY_UNAVAILABLE';

  constructor(
    message: string,
    readonly cause?: unknown,
  ) {
    super(message);
  }
}

/**
 * An inbound event failed checksum verification.
 *
 * Never downgrade this to a warning: an unverified event is indistinguishable
 * from an attacker POSTing `{"status":"APPROVED"}` for their own transaction.
 */
export class GatewayEventVerificationError extends DomainError {
  readonly code = 'GATEWAY_EVENT_VERIFICATION_FAILED';
}

/** The gateway reported a status outside the vocabulary we understand. */
export class UnknownGatewayStatusError extends DomainError {
  readonly code = 'UNKNOWN_GATEWAY_STATUS';

  constructor(status: string) {
    super(`Gateway returned an unrecognised status: ${status}`);
  }
}
