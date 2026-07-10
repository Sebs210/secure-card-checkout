import { Transaction } from '../../domain/payment/transaction';
import { TransactionStatus } from '../../domain/payment/transaction-status';
import { TransactionNotFoundError } from '../../domain/shared/domain.error';
import { Money } from '../../domain/shared/money';
import { FakePaymentGateway } from '../testing/fake-payment-gateway';
import { InMemoryUnitOfWork } from '../testing/in-memory-unit-of-work';
import {
  aCard,
  aCustomer,
  anAddress,
  aProduct,
  FixedClock,
  SequentialIdGenerator,
} from '../testing/test-doubles';
import { FinalizeTransactionUseCase } from './finalize-transaction.use-case';
import {
  GetPaymentStatusUseCase,
  PENDING_TIMEOUT_MS,
} from './get-payment-status.use-case';

const NOW = new Date('2026-07-10T12:00:00.000Z');

describe('GetPaymentStatusUseCase', () => {
  let unitOfWork: InMemoryUnitOfWork;
  let gateway: FakePaymentGateway;
  let clock: FixedClock;
  let useCase: GetPaymentStatusUseCase;

  const seedPending = (options: { gatewayTransactionId?: string } = {}) => {
    const product = aProduct({ stock: 5 });
    product.reserve(2);
    unitOfWork.seedProducts(product);

    const transaction = Transaction.create({
      id: 'txn_1',
      reference: 'REF-1',
      items: [
        {
          productId: product.id,
          sku: product.sku,
          name: product.name,
          unitPriceInCents: product.price.amountInCents,
          quantity: 2,
        },
      ],
      customer: aCustomer(),
      deliveryAddress: anAddress(),
      card: aCard(),
      baseFee: Money.fromCents(150_000),
      deliveryFee: Money.zero(),
      createdAt: NOW,
    });
    if (options.gatewayTransactionId) {
      transaction.attachGatewayTransactionId(options.gatewayTransactionId);
    }
    unitOfWork.seedTransaction(transaction);
    return transaction;
  };

  beforeEach(() => {
    unitOfWork = new InMemoryUnitOfWork();
    gateway = new FakePaymentGateway();
    clock = new FixedClock(NOW);
    useCase = new GetPaymentStatusUseCase(
      unitOfWork,
      gateway,
      new FinalizeTransactionUseCase(
        unitOfWork,
        clock,
        new SequentialIdGenerator(),
      ),
      clock,
    );
  });

  it('rejects an unknown transaction', async () => {
    await expect(useCase.execute('ghost')).rejects.toThrow(
      TransactionNotFoundError,
    );
  });

  describe('already settled', () => {
    it('returns the stored transaction without calling the gateway', async () => {
      seedPending({ gatewayTransactionId: 'gw_txn_1' });
      gateway.fetchTransactionResult = {
        id: 'gw_txn_1',
        status: TransactionStatus.APPROVED,
        statusMessage: 'approved',
      };
      await useCase.execute('txn_1');
      gateway.fetchedTransactionIds.length = 0;

      const transaction = await useCase.execute('txn_1');

      expect(transaction.isApproved).toBe(true);
      expect(gateway.fetchedTransactionIds).toEqual([]);
    });
  });

  describe('pending with a gateway id', () => {
    it('leaves it pending while the gateway still says PENDING', async () => {
      seedPending({ gatewayTransactionId: 'gw_txn_1' });

      const transaction = await useCase.execute('txn_1');

      expect(transaction.isPending).toBe(true);
      expect(gateway.fetchedTransactionIds).toEqual(['gw_txn_1']);
      expect(unitOfWork.productById('prod_1').reservedStock).toBe(2);
    });

    it('settles it when the gateway reports APPROVED', async () => {
      seedPending({ gatewayTransactionId: 'gw_txn_1' });
      gateway.fetchTransactionResult = {
        id: 'gw_txn_1',
        status: TransactionStatus.APPROVED,
        statusMessage: 'Transaction approved',
      };

      const transaction = await useCase.execute('txn_1');

      expect(transaction.isApproved).toBe(true);
      expect(unitOfWork.productById('prod_1').stock).toBe(3);
      expect(unitOfWork.deliveriesForTransaction('txn_1')).toHaveLength(1);
    });

    it('settles it and releases stock when the gateway reports DECLINED', async () => {
      seedPending({ gatewayTransactionId: 'gw_txn_1' });
      gateway.fetchTransactionResult = {
        id: 'gw_txn_1',
        status: TransactionStatus.DECLINED,
        statusMessage: 'Insufficient funds',
      };

      const transaction = await useCase.execute('txn_1');

      expect(transaction.status).toBe(TransactionStatus.DECLINED);
      const product = unitOfWork.productById('prod_1');
      expect(product.stock).toBe(5);
      expect(product.reservedStock).toBe(0);
    });
  });

  // A charge request that died before returning an id would otherwise hold its
  // reserved units forever: there is no cron on Lambda, so the sweep is on read.
  describe('pending without a gateway id', () => {
    it('stays pending before the timeout elapses', async () => {
      seedPending();
      clock.advanceBy(PENDING_TIMEOUT_MS - 1);

      const transaction = await useCase.execute('txn_1');

      expect(transaction.isPending).toBe(true);
      expect(unitOfWork.productById('prod_1').reservedStock).toBe(2);
      expect(gateway.fetchedTransactionIds).toEqual([]);
    });

    it('expires into ERROR once the timeout elapses', async () => {
      seedPending();
      clock.advanceBy(PENDING_TIMEOUT_MS);

      const transaction = await useCase.execute('txn_1');

      expect(transaction.status).toBe(TransactionStatus.ERROR);
      expect(transaction.statusMessage).toMatch(/expired/i);
    });

    it('releases the reserved stock when it expires', async () => {
      seedPending();
      clock.advanceBy(PENDING_TIMEOUT_MS);

      await useCase.execute('txn_1');

      const product = unitOfWork.productById('prod_1');
      expect(product.stock).toBe(5);
      expect(product.reservedStock).toBe(0);
    });
  });
});
