import {
  ArgumentsHost,
  Catch,
  ExceptionFilter,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import { Response } from 'express';
import {
  GatewayEventVerificationError,
  GatewayRejectedError,
  GatewayUnavailableError,
  UnknownGatewayStatusError,
} from '../../application/application.error';
import { DomainError } from '../../domain/shared/domain.error';

/**
 * The single place where a business rule becomes an HTTP status.
 *
 * Controllers therefore never catch anything, and the mobile app can branch on
 * the stable `code` rather than on a human-readable message.
 */
const STATUS_BY_CODE: Record<string, HttpStatus> = {
  INSUFFICIENT_STOCK: HttpStatus.CONFLICT,
  INVALID_TRANSACTION_TRANSITION: HttpStatus.CONFLICT,
  PRODUCT_NOT_FOUND: HttpStatus.NOT_FOUND,
  TRANSACTION_NOT_FOUND: HttpStatus.NOT_FOUND,
  EMPTY_CART: HttpStatus.BAD_REQUEST,
  AMOUNT_BELOW_MINIMUM: HttpStatus.BAD_REQUEST,
  INVALID_MONEY: HttpStatus.BAD_REQUEST,
  INVALID_STOCK_OPERATION: HttpStatus.BAD_REQUEST,
  INVALID_CUSTOMER: HttpStatus.BAD_REQUEST,
  CURRENCY_MISMATCH: HttpStatus.BAD_REQUEST,
  GATEWAY_REJECTED: HttpStatus.BAD_GATEWAY,
  GATEWAY_UNAVAILABLE: HttpStatus.SERVICE_UNAVAILABLE,
  UNKNOWN_GATEWAY_STATUS: HttpStatus.BAD_GATEWAY,
  GATEWAY_EVENT_VERIFICATION_FAILED: HttpStatus.UNAUTHORIZED,
};

@Catch(DomainError)
export class DomainExceptionFilter implements ExceptionFilter<DomainError> {
  private readonly logger = new Logger(DomainExceptionFilter.name);

  catch(error: DomainError, host: ArgumentsHost): void {
    const response = host.switchToHttp().getResponse<Response>();
    const status = STATUS_BY_CODE[error.code] ?? HttpStatus.BAD_REQUEST;

    if (isInfrastructureFailure(error)) {
      this.logger.error(`${error.code}: ${error.message}`, error.stack);
    } else {
      this.logger.warn(`${error.code}: ${error.message}`);
    }

    response.status(status).json({
      statusCode: status,
      code: error.code,
      message: error.message,
    });
  }
}

/** These mean *we* are broken, not that the caller sent something silly. */
function isInfrastructureFailure(error: DomainError): boolean {
  return (
    error instanceof GatewayUnavailableError ||
    error instanceof GatewayRejectedError ||
    error instanceof UnknownGatewayStatusError ||
    error instanceof GatewayEventVerificationError
  );
}
