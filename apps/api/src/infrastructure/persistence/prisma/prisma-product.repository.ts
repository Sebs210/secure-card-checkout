import { Product } from '../../../domain/catalog/product';
import { ProductRepository } from '../../../domain/catalog/product.repository';
import { PrismaTransactionClient } from './prisma-client.types';
import { toProduct } from './prisma.mappers';

export class PrismaProductRepository implements ProductRepository {
  constructor(private readonly prisma: PrismaTransactionClient) {}

  async findAll(): Promise<Product[]> {
    const rows = await this.prisma.product.findMany({
      orderBy: { sku: 'asc' },
    });
    return rows.map(toProduct);
  }

  async findByIds(ids: readonly string[]): Promise<Product[]> {
    if (ids.length === 0) {
      return [];
    }
    const rows = await this.prisma.product.findMany({
      where: { id: { in: [...new Set(ids)] } },
    });
    return rows.map(toProduct);
  }

  async save(product: Product): Promise<void> {
    const { id, stock, reservedStock } = product.toSnapshot();
    await this.prisma.product.update({
      where: { id },
      data: { stock, reservedStock },
    });
  }

  async saveMany(products: readonly Product[]): Promise<void> {
    // Sequential on purpose: Prisma's interactive transactions do not multiplex,
    // and the row count here is the size of a shopping cart.
    for (const product of products) {
      await this.save(product);
    }
  }
}
