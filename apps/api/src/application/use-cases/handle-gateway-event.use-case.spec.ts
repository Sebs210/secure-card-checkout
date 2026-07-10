import { Transaction } from '../../domain/payment/transaction';
import { TransactionStatus } from '../../domain/payment/transaction-status';
import { Money } from '../../domain/shared/money';
import { GatewayEventVerificationError } from '../application.error';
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
  GatewayEventOutcome,
  HandleGatewayEventUseCase,
} from './handle-gateway-event.use-case';

const NOW = new Date('2026-07-10T12:00:00.000Z');
const RAW_EVENT = { event: 'transaction.updated' };

describe('HandleGatewayEventUseCase', () => {
  let unitOfWork: InMemoryUnitOfWork;
  let gateway: FakePaymentGateway;
  let finalize: FinalizeTransactionUseCase;
  let useCase: HandleGatewayEventUseCase;

  const seedPending = () => {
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
    transaction.attachGatewayTransactionId('gw_txn_1');
    unitOfWork.seedTransaction(transaction);
  };

  beforeEach(() => {
    unitOfWork = new InMemoryUnitOfWork();
    gateway = new FakePaymentGateway();
    finalize = new FinalizeTransactionUseCase(
      unitOfWork,
      new FixedClock(NOW),
      new SequentialIdGenerator(),
    );
    useCase = new HandleGatewayEventUseCase(unitOfWork, gateway, finalize);
  });

  // An unverified event is indistinguishable from an attacker POSTing
  // {"status":"APPROVED"} for their own transaction.
  it('propagates a checksum failure instead of trusting the event', async () => {
    seedPending();
    gateway.verificationError = new GatewayEventVerificationError(
      'bad checksum',
    );

    await expect(useCase.execute(RAW_EVENT)).rejects.toThrow(
      GatewayEventVerificationError,
    );
    expect(unitOfWork.transactionById('txn_1').isPending).toBe(true);
  });

  it('settles the transaction and confirms stock on an APPROVED event', async () => {
    seedPending();

    const outcome = await useCase.execute(RAW_EVENT);

    expect(outcome).toBe(GatewayEventOutcome.FINALIZED);
    const product = unitOfWork.productById('prod_1');
    expect(product.stock).toBe(3);
    expect(unitOfWork.deliveriesForTransaction('txn_1')).toHaveLength(1);
  });

  it('releases stock on a DECLINED event', async () => {
    seedPending();
    gateway.parsedEvent = {
      gatewayTransactionId: 'gw_txn_1',
      status: TransactionStatus.DECLINED,
      statusMessage: 'Insufficient funds',
    };

    await useCase.execute(RAW_EVENT);

    expect(unitOfWork.productById('prod_1').reservedStock).toBe(0);
    expect(unitOfWork.productById('prod_1').stock).toBe(5);
  });

  // Every non-2xx makes the gateway retry, so anything short of a bad checksum
  // has to be acknowledged.
  it('acknowledges an event for a transaction it does not know', async () => {
    gateway.parsedEvent = {
      gatewayTransactionId: 'gw_unknown',
      status: TransactionStatus.APPROVED,
      statusMessage: null,
    };

    await expect(useCase.execute(RAW_EVENT)).resolves.toBe(
      GatewayEventOutcome.IGNORED_UNKNOWN_TRANSACTION,
    );
  });

  it('acknowledges a non-terminal event without touching the transaction', async () => {
    seedPending();
    gateway.parsedEvent = {
      gatewayTransactionId: 'gw_txn_1',
      status: TransactionStatus.PENDING,
      statusMessage: null,
    };

    const outcome = await useCase.execute(RAW_EVENT);

    expect(outcome).toBe(GatewayEventOutcome.IGNORED_NON_TERMINAL);
    expect(unitOfWork.productById('prod_1').reservedStock).toBe(2);
  });

  it('acknowledges a duplicate event without decrementing stock twice', async () => {
    seedPending();

    await useCase.execute(RAW_EVENT);
    await useCase.execute(RAW_EVENT);

    expect(unitOfWork.productById('prod_1').stock).toBe(3);
    expect(unitOfWork.deliveriesForTransaction('txn_1')).toHaveLength(1);
  });

  // Only a settled-status conflict is benign. A database failure must surface
  // as a non-2xx so the gateway retries the delivery.
  it('propagates an unexpected failure instead of acknowledging the event', async () => {
    seedPending();
    const outage = new Error('connection terminated unexpectedly');
    jest.spyOn(finalize, 'execute').mockRejectedValueOnce(outage);

    await expect(useCase.execute(RAW_EVENT)).rejects.toThrow(outage);
  });

  it('acknowledges an event that contradicts an already settled transaction', async () => {
    seedPending();
    await finalize.execute('txn_1', TransactionStatus.DECLINED, 'declined');

    const outcome = await useCase.execute(RAW_EVENT);

    expect(outcome).toBe(GatewayEventOutcome.IGNORED_ALREADY_SETTLED);
    expect(unitOfWork.transactionById('txn_1').status).toBe(
      TransactionStatus.DECLINED,
    );
  });
});
