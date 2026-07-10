import { Delivery } from '../../../domain/delivery/delivery';
import { DeliveryRepository } from '../../../domain/delivery/delivery.repository';
import { PrismaTransactionClient } from './prisma-client.types';
import { toDelivery, toDeliveryRow } from './prisma.mappers';

export class PrismaDeliveryRepository implements DeliveryRepository {
  constructor(private readonly prisma: PrismaTransactionClient) {}

  async save(delivery: Delivery): Promise<void> {
    const row = toDeliveryRow(delivery);
    await this.prisma.delivery.upsert({
      where: { id: row.id },
      create: row,
      update: { status: row.status },
    });
  }

  async findByTransactionId(transactionId: string): Promise<Delivery | null> {
    const row = await this.prisma.delivery.findUnique({
      where: { transactionId },
    });
    return row ? toDelivery(row) : null;
  }
}
