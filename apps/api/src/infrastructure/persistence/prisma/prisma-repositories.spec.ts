import { Delivery } from '../../../domain/delivery/delivery';
import { Product } from '../../../domain/catalog/product';
import { Transaction } from '../../../domain/payment/transaction';
import { Money } from '../../../domain/shared/money';
import { PrismaTransactionClient } from './prisma-client.types';
import { PrismaDeliveryRepository } from './prisma-delivery.repository';
import { PrismaProductRepository } from './prisma-product.repository';
import { PrismaTransactionRepository } from './prisma-transaction.repository';

const CREATED_AT = new Date('2026-07-10T12:00:00.000Z');

const productRow = {
  id: 'prod_1',
  sku: 'KBD-001',
  name: 'Mechanical Keyboard',
  description: 'Hot-swappable',
  imageUrl: 'keyboard',
  priceInCents: 42_990_000,
  stock: 10,
  reservedStock: 0,
};

const transactionRow = {
  id: 'txn_1',
  reference: 'SCC-REF-1',
  status: 'PENDING',
  statusMessage: null,
  subtotalInCents: 42_990_000,
  baseFeeInCents: 150_000,
  deliveryFeeInCents: 0,
  totalInCents: 43_140_000,
  items: [
    {
      productId: 'prod_1',
      sku: 'KBD-001',
      name: 'Mechanical Keyboard',
      unitPriceInCents: 42_990_000,
      quantity: 1,
    },
  ],
  customer: {
    email: 'buyer@example.com',
    fullName: 'Ada Lovelace',
    phoneNumber: '3001234567',
    legalId: '1020304050',
  },
  deliveryAddress: {
    addressLine: 'Cra 7 # 71-21',
    city: 'Bogota',
    region: 'Cundinamarca',
    postalCode: '110231',
  },
  card: { brand: 'VISA', lastFour: '4242', installments: 1 },
  gatewayTransactionId: null,
  createdAt: CREATED_AT,
  finalizedAt: null,
};

const makeClient = () => ({
  product: {
    findMany: jest.fn(),
    update: jest.fn(),
  },
  transaction: {
    upsert: jest.fn(),
    findUnique: jest.fn(),
  },
  delivery: {
    upsert: jest.fn(),
    findUnique: jest.fn(),
  },
  idempotencyKey: {
    findUnique: jest.fn(),
    create: jest.fn(),
  },
});

describe('PrismaProductRepository', () => {
  let client: ReturnType<typeof makeClient>;
  let repository: PrismaProductRepository;

  beforeEach(() => {
    client = makeClient();
    repository = new PrismaProductRepository(
      client as unknown as PrismaTransactionClient,
    );
  });

  it('lists the catalog in a stable order', async () => {
    client.product.findMany.mockResolvedValue([productRow]);

    const products = await repository.findAll();

    expect(products[0].id).toBe('prod_1');
    expect(client.product.findMany).toHaveBeenCalledWith({
      orderBy: { sku: 'asc' },
    });
  });

  it('short-circuits an empty id list rather than querying for nothing', async () => {
    await expect(repository.findByIds([])).resolves.toEqual([]);
    expect(client.product.findMany).not.toHaveBeenCalled();
  });

  it('deduplicates ids before querying', async () => {
    client.product.findMany.mockResolvedValue([productRow]);

    await repository.findByIds(['prod_1', 'prod_1', 'prod_2']);

    expect(client.product.findMany).toHaveBeenCalledWith({
      where: { id: { in: ['prod_1', 'prod_2'] } },
    });
  });

  // Name, price and description are catalog data, not transaction state; a save
  // triggered by a payment must not silently rewrite them.
  it('persists only the stock columns', async () => {
    const product = Product.rehydrate(productRow);
    product.reserve(3);

    await repository.save(product);

    expect(client.product.update).toHaveBeenCalledWith({
      where: { id: 'prod_1' },
      data: { stock: 10, reservedStock: 3 },
    });
  });

  it('saves every product in a batch', async () => {
    const first = Product.rehydrate(productRow);
    const second = Product.rehydrate({ ...productRow, id: 'prod_2' });

    await repository.saveMany([first, second]);

    expect(client.product.update).toHaveBeenCalledTimes(2);
  });
});

describe('PrismaTransactionRepository', () => {
  let client: ReturnType<typeof makeClient>;
  let repository: PrismaTransactionRepository;

  const aTransaction = (): Transaction =>
    Transaction.create({
      id: 'txn_1',
      reference: 'SCC-REF-1',
      items: transactionRow.items,
      customer: transactionRow.customer,
      deliveryAddress: transactionRow.deliveryAddress,
      card: transactionRow.card,
      baseFee: Money.fromCents(150_000),
      deliveryFee: Money.zero(),
      createdAt: CREATED_AT,
    });

  beforeEach(() => {
    client = makeClient();
    repository = new PrismaTransactionRepository(
      client as unknown as PrismaTransactionClient,
    );
  });

  // save() is called both to create and to settle, so it has to be an upsert.
  it('upserts, never blindly inserts', async () => {
    await repository.save(aTransaction());

    expect(client.transaction.upsert).toHaveBeenCalledTimes(1);
    const call = client.transaction.upsert.mock.calls[0][0];
    expect(call.where).toEqual({ id: 'txn_1' });
  });

  it('never rewrites the id, reference or creation time on update', async () => {
    await repository.save(aTransaction());

    const { update } = client.transaction.upsert.mock.calls[0][0];
    expect(update).not.toHaveProperty('id');
    expect(update).not.toHaveProperty('reference');
    expect(update).not.toHaveProperty('createdAt');
    expect(update.status).toBe('PENDING');
  });

  it.each([
    ['findById', 'txn_1', { id: 'txn_1' }],
    ['findByReference', 'SCC-REF-1', { reference: 'SCC-REF-1' }],
    ['findByGatewayTransactionId', 'gw_1', { gatewayTransactionId: 'gw_1' }],
  ] as const)(
    '%s queries by its unique column',
    async (method, argument, where) => {
      client.transaction.findUnique.mockResolvedValue(transactionRow);

      const found = await repository[method](argument);

      expect(client.transaction.findUnique).toHaveBeenCalledWith({ where });
      expect(found?.id).toBe('txn_1');
    },
  );

  it('returns null when the transaction does not exist', async () => {
    client.transaction.findUnique.mockResolvedValue(null);
    await expect(repository.findById('ghost')).resolves.toBeNull();
  });

  it('resolves an idempotency key to its original transaction', async () => {
    client.idempotencyKey.findUnique.mockResolvedValue({
      key: 'key-1',
      transaction: transactionRow,
    });

    const found = await repository.findByIdempotencyKey('key-1');

    expect(found?.id).toBe('txn_1');
    expect(client.idempotencyKey.findUnique).toHaveBeenCalledWith({
      where: { key: 'key-1' },
      include: { transaction: true },
    });
  });

  it('returns null for an unseen idempotency key', async () => {
    client.idempotencyKey.findUnique.mockResolvedValue(null);
    await expect(repository.findByIdempotencyKey('key-1')).resolves.toBeNull();
  });

  it('links an idempotency key to a transaction', async () => {
    await repository.linkIdempotencyKey('key-1', 'txn_1');

    expect(client.idempotencyKey.create).toHaveBeenCalledWith({
      data: { key: 'key-1', transactionId: 'txn_1' },
    });
  });
});

describe('PrismaDeliveryRepository', () => {
  let client: ReturnType<typeof makeClient>;
  let repository: PrismaDeliveryRepository;

  const aDelivery = (): Delivery =>
    Delivery.create({
      id: 'del_1',
      transactionId: 'txn_1',
      customer: transactionRow.customer,
      address: transactionRow.deliveryAddress,
      items: transactionRow.items,
      createdAt: CREATED_AT,
    });

  beforeEach(() => {
    client = makeClient();
    repository = new PrismaDeliveryRepository(
      client as unknown as PrismaTransactionClient,
    );
  });

  it('upserts so a replayed settlement cannot duplicate the delivery', async () => {
    await repository.save(aDelivery());

    const call = client.delivery.upsert.mock.calls[0][0];
    expect(call.where).toEqual({ id: 'del_1' });
    expect(call.create.transactionId).toBe('txn_1');
    expect(call.update).toEqual({ status: 'ASSIGNED' });
  });

  it('finds the delivery assigned to a transaction', async () => {
    client.delivery.findUnique.mockResolvedValue({
      id: 'del_1',
      transactionId: 'txn_1',
      status: 'ASSIGNED',
      customer: transactionRow.customer,
      address: transactionRow.deliveryAddress,
      items: transactionRow.items,
      createdAt: CREATED_AT,
    });

    const delivery = await repository.findByTransactionId('txn_1');

    expect(delivery?.id).toBe('del_1');
    expect(delivery?.totalUnits).toBe(1);
  });

  it('returns null when no delivery was assigned', async () => {
    client.delivery.findUnique.mockResolvedValue(null);
    await expect(repository.findByTransactionId('txn_1')).resolves.toBeNull();
  });
});
