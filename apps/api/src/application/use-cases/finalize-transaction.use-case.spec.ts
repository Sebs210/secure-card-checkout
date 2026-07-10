import { Transaction } from '../../domain/payment/transaction';
import { TransactionStatus } from '../../domain/payment/transaction-status';
import { Money } from '../../domain/shared/money';
import {
  InvalidTransactionTransitionError,
  TransactionNotFoundError,
} from '../../domain/shared/domain.error';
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

const NOW = new Date('2026-07-10T12:00:00.000Z');

describe('FinalizeTransactionUseCase', () => {
  let unitOfWork: InMemoryUnitOfWork;
  let clock: FixedClock;
  let useCase: FinalizeTransactionUseCase;

  /** Seeds a product with `quantity` units already reserved by transaction `txn_1`. */
  const seedPendingPayment = (quantity = 2): Transaction => {
    const product = aProduct({ stock: 5 });
    product.reserve(quantity);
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
          quantity,
        },
      ],
      customer: aCustomer(),
      deliveryAddress: anAddress(),
      card: aCard(),
      baseFee: Money.fromCents(150_000),
      deliveryFee: Money.zero(),
      createdAt: NOW,
    });
    transaction.attachGatewayTransactionId('gw_txn_1');
    unitOfWork.seedTransaction(transaction);
    return transaction;
  };

  beforeEach(() => {
    unitOfWork = new InMemoryUnitOfWork();
    clock = new FixedClock(NOW);
    useCase = new FinalizeTransactionUseCase(
      unitOfWork,
      clock,
      new SequentialIdGenerator(),
    );
  });

  describe('APPROVED', () => {
    it('confirms the reservation, removing the units from stock', async () => {
      seedPendingPayment(2);

      await useCase.execute('txn_1', TransactionStatus.APPROVED, 'approved');

      const product = unitOfWork.productById('prod_1');
      expect(product.stock).toBe(3);
      expect(product.reservedStock).toBe(0);
    });

    it('assigns the products to the customer via a delivery', async () => {
      seedPendingPayment(2);

      await useCase.execute('txn_1', TransactionStatus.APPROVED, 'approved');

      const [delivery] = unitOfWork.deliveriesForTransaction('txn_1');
      expect(delivery).toBeDefined();
      expect(delivery.customer.email).toBe('buyer@example.com');
      expect(delivery.address).toEqual(anAddress());
      expect(delivery.totalUnits).toBe(2);
    });

    it('records the terminal status and the finalization timestamp', async () => {
      seedPendingPayment();
      clock.advanceBy(5_000);

      const transaction = await useCase.execute(
        'txn_1',
        TransactionStatus.APPROVED,
        'Transaction approved',
      );

      expect(transaction.status).toBe(TransactionStatus.APPROVED);
      expect(transaction.statusMessage).toBe('Transaction approved');
      expect(transaction.finalizedAt).toEqual(
        new Date('2026-07-10T12:00:05.000Z'),
      );
    });
  });

  describe.each([
    TransactionStatus.DECLINED,
    TransactionStatus.ERROR,
    TransactionStatus.VOIDED,
  ] as const)('%s', (status) => {
    it('releases the reservation, putting the units back on sale', async () => {
      seedPendingPayment(2);

      await useCase.execute('txn_1', status, 'rejected');

      const product = unitOfWork.productById('prod_1');
      expect(product.stock).toBe(5);
      expect(product.reservedStock).toBe(0);
      expect(product.availableStock).toBe(5);
    });

    it('assigns no delivery', async () => {
      seedPendingPayment();

      await useCase.execute('txn_1', status, 'rejected');

      expect(unitOfWork.deliveriesForTransaction('txn_1')).toHaveLength(0);
    });
  });

  describe('idempotency', () => {
    // The webhook and the polling reconciliation both call this, always.
    it('does not decrement stock twice for a repeated APPROVED', async () => {
      seedPendingPayment(2);

      await useCase.execute('txn_1', TransactionStatus.APPROVED, 'approved');
      await useCase.execute('txn_1', TransactionStatus.APPROVED, 'approved');

      expect(unitOfWork.productById('prod_1').stock).toBe(3);
    });

    it('does not assign a second delivery for a repeated APPROVED', async () => {
      seedPendingPayment();

      await useCase.execute('txn_1', TransactionStatus.APPROVED, 'approved');
      await useCase.execute('txn_1', TransactionStatus.APPROVED, 'approved');

      expect(unitOfWork.deliveriesForTransaction('txn_1')).toHaveLength(1);
    });

    it('does not release stock twice for a repeated DECLINED', async () => {
      seedPendingPayment(2);

      await useCase.execute('txn_1', TransactionStatus.DECLINED, 'declined');
      await useCase.execute('txn_1', TransactionStatus.DECLINED, 'declined');

      const product = unitOfWork.productById('prod_1');
      expect(product.stock).toBe(5);
      expect(product.reservedStock).toBe(0);
    });

    it('keeps the first status message on a repeated settle', async () => {
      seedPendingPayment();

      await useCase.execute('txn_1', TransactionStatus.APPROVED, 'first');
      const transaction = await useCase.execute(
        'txn_1',
        TransactionStatus.APPROVED,
        'second',
      );

      expect(transaction.statusMessage).toBe('first');
    });
  });

  describe('conflicts', () => {
    it('refuses to overwrite one terminal status with another', async () => {
      seedPendingPayment();
      await useCase.execute('txn_1', TransactionStatus.APPROVED, 'approved');

      await expect(
        useCase.execute('txn_1', TransactionStatus.DECLINED, 'declined'),
      ).rejects.toThrow(InvalidTransactionTransitionError);
    });

    it('leaves stock untouched when it refuses', async () => {
      seedPendingPayment(2);
      await useCase.execute('txn_1', TransactionStatus.APPROVED, 'approved');

      await useCase
        .execute('txn_1', TransactionStatus.DECLINED, 'declined')
        .catch(() => undefined);

      expect(unitOfWork.productById('prod_1').stock).toBe(3);
    });

    it('rejects an unknown transaction', async () => {
      await expect(
        useCase.execute('ghost', TransactionStatus.APPROVED, null),
      ).rejects.toThrow(TransactionNotFoundError);
    });
  });

  // A crash after saving the delivery but before saving the transaction would
  // replay this path; the delivery must not be duplicated.
  it('does not re-assign a delivery that already exists for the transaction', async () => {
    seedPendingPayment();
    const transaction = unitOfWork.transactionById('txn_1');
    unitOfWork.deliveries.set('pre_existing', {
      id: 'pre_existing',
      transactionId: 'txn_1',
      status: 'ASSIGNED',
      customer: transaction.customer,
      address: transaction.deliveryAddress,
      items: [...transaction.items],
      createdAt: NOW,
    });

    await useCase.execute('txn_1', TransactionStatus.APPROVED, 'approved');

    const deliveries = unitOfWork.deliveriesForTransaction('txn_1');
    expect(deliveries).toHaveLength(1);
    expect(deliveries[0].id).toBe('pre_existing');
  });

  it('settles the payment even if the product was removed from the catalog', async () => {
    seedPendingPayment();
    unitOfWork.products.clear();

    const transaction = await useCase.execute(
      'txn_1',
      TransactionStatus.APPROVED,
      'approved',
    );

    expect(transaction.isApproved).toBe(true);
    expect(unitOfWork.deliveriesForTransaction('txn_1')).toHaveLength(1);
  });
});
