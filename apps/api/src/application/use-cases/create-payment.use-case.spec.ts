import { TransactionStatus } from '../../domain/payment/transaction-status';
import { FeePolicy } from '../../domain/pricing/fee-policy';
import {
  InsufficientStockError,
  ProductNotFoundError,
} from '../../domain/shared/domain.error';
import {
  GatewayRejectedError,
  GatewayUnavailableError,
} from '../application.error';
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
import {
  CreatePaymentCommand,
  CreatePaymentUseCase,
} from './create-payment.use-case';
import { FinalizeTransactionUseCase } from './finalize-transaction.use-case';

const NOW = new Date('2026-07-10T12:00:00.000Z');

describe('CreatePaymentUseCase', () => {
  let unitOfWork: InMemoryUnitOfWork;
  let gateway: FakePaymentGateway;
  let clock: FixedClock;
  let useCase: CreatePaymentUseCase;

  const command = (
    overrides: Partial<CreatePaymentCommand> = {},
  ): CreatePaymentCommand => ({
    items: [{ productId: 'prod_1', quantity: 2 }],
    customer: aCustomer(),
    deliveryAddress: anAddress(),
    card: aCard(),
    ...overrides,
  });

  beforeEach(() => {
    unitOfWork = new InMemoryUnitOfWork();
    gateway = new FakePaymentGateway();
    clock = new FixedClock(NOW);
    const idGenerator = new SequentialIdGenerator();
    const finalize = new FinalizeTransactionUseCase(
      unitOfWork,
      clock,
      idGenerator,
    );
    useCase = new CreatePaymentUseCase(
      unitOfWork,
      gateway,
      finalize,
      new FeePolicy(),
      clock,
      idGenerator,
    );
    unitOfWork.seedProducts(aProduct({ stock: 5, priceInCents: 10_000_000 }));
  });

  describe('happy path', () => {
    it('creates the transaction PENDING before contacting the gateway', async () => {
      const transaction = await useCase.execute(command());

      expect(transaction.status).toBe(TransactionStatus.PENDING);
      expect(transaction.reference).toBe('REF-1');
      expect(transaction.gatewayTransactionId).toBe('gw_txn_1');
    });

    it('reserves stock without removing it from the catalog', async () => {
      await useCase.execute(command());

      const product = unitOfWork.productById('prod_1');
      expect(product.stock).toBe(5);
      expect(product.reservedStock).toBe(2);
      expect(product.availableStock).toBe(3);
    });

    it('prices the order from the catalog, never from the client', async () => {
      const transaction = await useCase.execute(command());

      expect(transaction.subtotal.amountInCents).toBe(20_000_000);
      expect(transaction.items[0].unitPriceInCents).toBe(10_000_000);
    });

    it('applies the fee policy to the total', async () => {
      // 20.000.000 cents = 200.000 COP, exactly the free-delivery threshold.
      const transaction = await useCase.execute(command());

      expect(transaction.baseFee.amountInCents).toBe(
        FeePolicy.BASE_FEE_IN_CENTS,
      );
      expect(transaction.deliveryFee.isZero()).toBe(true);
      expect(transaction.total.amountInCents).toBe(
        20_000_000 + FeePolicy.BASE_FEE_IN_CENTS,
      );
    });

    it('charges the gateway the server-computed total, not the subtotal', async () => {
      const transaction = await useCase.execute(command());

      expect(gateway.chargeRequests).toHaveLength(1);
      expect(gateway.chargeRequests[0]).toMatchObject({
        reference: transaction.reference,
        amountInCents: transaction.total.amountInCents,
        customerEmail: 'buyer@example.com',
        cardToken: 'tok_test_123',
        installments: 1,
        acceptanceToken: 'acceptance_jwt',
        personalDataAuthToken: 'personal_data_jwt',
      });
    });

    it('persists the gateway transaction id so it can be reconciled later', async () => {
      const transaction = await useCase.execute(command());

      expect(
        unitOfWork.transactionById(transaction.id).gatewayTransactionId,
      ).toBe('gw_txn_1');
    });

    it('never persists the card token, only the brand and last four digits', async () => {
      const transaction = await useCase.execute(command());

      const stored = JSON.stringify(unitOfWork.transactionById(transaction.id));
      expect(stored).not.toContain('tok_test_123');
      expect(transaction.card).toEqual({
        brand: 'VISA',
        lastFour: '4242',
        installments: 1,
      });
    });

    it('sums multiple line items', async () => {
      unitOfWork.seedProducts(
        aProduct({
          id: 'prod_2',
          sku: 'MSE-002',
          priceInCents: 3_000_000,
          stock: 9,
        }),
      );

      const transaction = await useCase.execute(
        command({
          items: [
            { productId: 'prod_1', quantity: 1 },
            { productId: 'prod_2', quantity: 3 },
          ],
        }),
      );

      expect(transaction.subtotal.amountInCents).toBe(10_000_000 + 9_000_000);
      expect(unitOfWork.productById('prod_2').reservedStock).toBe(3);
    });
  });

  describe('gateway settles immediately', () => {
    it('confirms stock and assigns a delivery when the charge is already APPROVED', async () => {
      gateway.chargeResult = {
        id: 'gw_txn_1',
        status: TransactionStatus.APPROVED,
        statusMessage: 'Transaction approved',
      };

      const transaction = await useCase.execute(command());

      expect(transaction.isApproved).toBe(true);
      const product = unitOfWork.productById('prod_1');
      expect(product.stock).toBe(3);
      expect(product.reservedStock).toBe(0);
      expect(unitOfWork.deliveriesForTransaction(transaction.id)).toHaveLength(
        1,
      );
    });

    it('releases stock and assigns no delivery when the charge is already DECLINED', async () => {
      gateway.chargeResult = {
        id: 'gw_txn_1',
        status: TransactionStatus.DECLINED,
        statusMessage: 'Insufficient funds',
      };

      const transaction = await useCase.execute(command());

      expect(transaction.status).toBe(TransactionStatus.DECLINED);
      expect(transaction.statusMessage).toBe('Insufficient funds');
      const product = unitOfWork.productById('prod_1');
      expect(product.stock).toBe(5);
      expect(product.reservedStock).toBe(0);
      expect(unitOfWork.deliveriesForTransaction(transaction.id)).toHaveLength(
        0,
      );
    });
  });

  describe('validation', () => {
    it('rejects an unknown product', async () => {
      await expect(
        useCase.execute(
          command({ items: [{ productId: 'ghost', quantity: 1 }] }),
        ),
      ).rejects.toThrow(ProductNotFoundError);
    });

    it('rejects an order larger than the available stock', async () => {
      await expect(
        useCase.execute(
          command({ items: [{ productId: 'prod_1', quantity: 6 }] }),
        ),
      ).rejects.toThrow(InsufficientStockError);
    });

    it('leaves no reservation behind when stock validation fails', async () => {
      await useCase
        .execute(command({ items: [{ productId: 'prod_1', quantity: 6 }] }))
        .catch(() => undefined);

      expect(unitOfWork.productById('prod_1').reservedStock).toBe(0);
      expect(unitOfWork.transactions.size).toBe(0);
    });

    it('never contacts the gateway when the order is invalid', async () => {
      await useCase
        .execute(command({ items: [{ productId: 'ghost', quantity: 1 }] }))
        .catch(() => undefined);

      expect(gateway.chargeRequests).toHaveLength(0);
    });
  });

  describe('gateway failures', () => {
    it('fails the transaction and releases stock when the charge is definitively rejected', async () => {
      gateway.chargeError = new GatewayRejectedError('Invalid card token');

      const transaction = await useCase.execute(command());

      expect(transaction.status).toBe(TransactionStatus.ERROR);
      expect(transaction.statusMessage).toBe('Invalid card token');
      const product = unitOfWork.productById('prod_1');
      expect(product.stock).toBe(5);
      expect(product.reservedStock).toBe(0);
    });

    // The charge may or may not exist. Releasing the stock here could mean
    // shipping nothing for a payment that later settles APPROVED.
    it('keeps the transaction PENDING and the stock reserved when the outcome is unknown', async () => {
      gateway.chargeError = new GatewayUnavailableError('socket hang up');

      await expect(useCase.execute(command())).rejects.toThrow(
        GatewayUnavailableError,
      );

      const stored = unitOfWork.transactionById('id_1');
      expect(stored.status).toBe(TransactionStatus.PENDING);
      expect(stored.gatewayTransactionId).toBeNull();
      expect(unitOfWork.productById('prod_1').reservedStock).toBe(2);
    });
  });

  describe('idempotency', () => {
    it('returns the original transaction instead of charging twice', async () => {
      const first = await useCase.execute(command({ idempotencyKey: 'key-1' }));
      const second = await useCase.execute(
        command({ idempotencyKey: 'key-1' }),
      );

      expect(second.id).toBe(first.id);
      expect(gateway.chargeRequests).toHaveLength(1);
    });

    it('reserves stock only once for a replayed request', async () => {
      await useCase.execute(command({ idempotencyKey: 'key-1' }));
      await useCase.execute(command({ idempotencyKey: 'key-1' }));

      expect(unitOfWork.productById('prod_1').reservedStock).toBe(2);
    });

    it('treats a different key as a different payment', async () => {
      const first = await useCase.execute(command({ idempotencyKey: 'key-1' }));
      const second = await useCase.execute(
        command({ idempotencyKey: 'key-2' }),
      );

      expect(second.id).not.toBe(first.id);
      expect(gateway.chargeRequests).toHaveLength(2);
      expect(unitOfWork.productById('prod_1').reservedStock).toBe(4);
    });
  });

  // Holding row locks across a network round-trip is how a payment API
  // deadlocks under load.
  it('fetches acceptance tokens before opening the database transaction', async () => {
    const runsAtFetchTime: number[] = [];
    const originalFetch = gateway.fetchAcceptanceTokens.bind(gateway);
    gateway.fetchAcceptanceTokens = async () => {
      runsAtFetchTime.push(unitOfWork.runCount);
      return originalFetch();
    };

    await useCase.execute(command());

    expect(runsAtFetchTime).toEqual([0]);
  });

  it('stamps the transaction with the injected clock', async () => {
    const transaction = await useCase.execute(command());
    expect(transaction.createdAt).toEqual(NOW);
  });
});
