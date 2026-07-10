import { PrismaClient } from './generated/client';

/**
 * The transaction-scoped client Prisma hands to `$transaction`. Repositories
 * take this rather than the root client so they can never escape the
 * transaction they were built for.
 */
export type PrismaTransactionClient = Omit<
  PrismaClient,
  '$connect' | '$disconnect' | '$transaction' | '$extends' | '$on' | '$use'
>;
