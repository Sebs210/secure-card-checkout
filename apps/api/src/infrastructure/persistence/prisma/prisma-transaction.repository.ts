import { Transaction } from '../../../domain/payment/transaction';
import { TransactionRepository } from '../../../domain/payment/transaction.repository';
import { PrismaTransactionClient } from './prisma-client.types';
import { toTransaction, toTransactionRow } from './prisma.mappers';

export class PrismaTransactionRepository implements TransactionRepository {
  constructor(private readonly prisma: PrismaTransactionClient) {}

  async save(transaction: Transaction): Promise<void> {
    const row = toTransactionRow(transaction);
    const { id, reference, createdAt, ...mutable } = row;

    await this.prisma.transaction.upsert({
      where: { id },
      create: { id, reference, createdAt, ...mutable },
      update: mutable,
    });
  }

  async findById(id: string): Promise<Transaction | null> {
    const row = await this.prisma.transaction.findUnique({ where: { id } });
    return row ? toTransaction(row) : null;
  }

  async findByReference(reference: string): Promise<Transaction | null> {
    const row = await this.prisma.transaction.findUnique({
      where: { reference },
    });
    return row ? toTransaction(row) : null;
  }

  async findByGatewayTransactionId(
    gatewayTransactionId: string,
  ): Promise<Transaction | null> {
    const row = await this.prisma.transaction.findUnique({
      where: { gatewayTransactionId },
    });
    return row ? toTransaction(row) : null;
  }

  async findByIdempotencyKey(
    idempotencyKey: string,
  ): Promise<Transaction | null> {
    const row = await this.prisma.idempotencyKey.findUnique({
      where: { key: idempotencyKey },
      include: { transaction: true },
    });
    return row ? toTransaction(row.transaction) : null;
  }

  async linkIdempotencyKey(
    idempotencyKey: string,
    transactionId: string,
  ): Promise<void> {
    await this.prisma.idempotencyKey.create({
      data: { key: idempotencyKey, transactionId },
    });
  }
}
