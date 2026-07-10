import { Injectable, Logger } from '@nestjs/common';
import {
  RepositoryContext,
  UnitOfWork,
} from '../../../application/ports/unit-of-work.port';
import { PrismaService } from './prisma.service';
import { PrismaProductRepository } from './prisma-product.repository';
import { PrismaTransactionRepository } from './prisma-transaction.repository';
import { PrismaDeliveryRepository } from './prisma-delivery.repository';
import { PrismaTransactionClient } from './prisma-client.types';

/** Postgres raises 40001 on a serialization failure; Prisma surfaces it as P2034. */
const SERIALIZATION_FAILURE = 'P2034';
const MAX_ATTEMPTS = 3;

/**
 * How long to wait for a connection before starting the transaction.
 *
 * Prisma's default is 2 seconds, which a serverless Postgres cannot meet: Neon
 * scales its compute to zero, so the first query after an idle period has to
 * wake it. That surfaced as `Unable to start a transaction in the given time` on
 * the very first request to the deployed Lambda.
 */
const TRANSACTION_MAX_WAIT_MS = 20_000;

/** How long the transaction itself may run before Postgres rolls it back. */
const TRANSACTION_TIMEOUT_MS = 20_000;

@Injectable()
export class PrismaUnitOfWork implements UnitOfWork {
  private readonly logger = new Logger(PrismaUnitOfWork.name);

  constructor(private readonly prisma: PrismaService) {}

  /**
   * Runs the closure in a SERIALIZABLE transaction.
   *
   * Serializable is what stops two concurrent checkouts from both reserving the
   * last unit. The price is that Postgres may abort one of them, so a losing
   * transaction is retried rather than surfaced — the closure must therefore
   * stay free of side effects outside the database.
   */
  async run<T>(
    work: (repositories: RepositoryContext) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 1; ; attempt += 1) {
      try {
        return await this.prisma.$transaction(
          (tx) => work(buildRepositories(tx as PrismaTransactionClient)),
          {
            isolationLevel: 'Serializable',
            maxWait: TRANSACTION_MAX_WAIT_MS,
            timeout: TRANSACTION_TIMEOUT_MS,
          },
        );
      } catch (error) {
        if (!isSerializationFailure(error) || attempt === MAX_ATTEMPTS) {
          throw error;
        }
        this.logger.warn(
          `Serialization conflict, retrying (attempt ${attempt + 1}/${MAX_ATTEMPTS})`,
        );
      }
    }
  }
}

function buildRepositories(tx: PrismaTransactionClient): RepositoryContext {
  return {
    products: new PrismaProductRepository(tx),
    transactions: new PrismaTransactionRepository(tx),
    deliveries: new PrismaDeliveryRepository(tx),
  };
}

function isSerializationFailure(error: unknown): boolean {
  return (
    typeof error === 'object' &&
    error !== null &&
    (error as { code?: string }).code === SERIALIZATION_FAILURE
  );
}
