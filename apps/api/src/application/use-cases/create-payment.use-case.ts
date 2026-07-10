import { Product } from '../../domain/catalog/product';
import {
  Transaction,
  TransactionCard,
  TransactionCustomer,
  TransactionItem,
} from '../../domain/payment/transaction';
import {
  isTerminalStatus,
  TransactionStatus,
} from '../../domain/payment/transaction-status';
import { FeePolicy } from '../../domain/pricing/fee-policy';
import { DeliveryAddress } from '../../domain/shared/address';
import { ProductNotFoundError } from '../../domain/shared/domain.error';
import { Money } from '../../domain/shared/money';
import { GatewayRejectedError } from '../application.error';
import { Clock } from '../ports/clock.port';
import { IdGenerator } from '../ports/id-generator.port';
import { PaymentGateway } from '../ports/payment-gateway.port';
import { UnitOfWork } from '../ports/unit-of-work.port';
import { FinalizeTransactionUseCase } from './finalize-transaction.use-case';

export interface CreatePaymentCommand {
  items: ReadonlyArray<{ productId: string; quantity: number }>;
  customer: TransactionCustomer;
  deliveryAddress: DeliveryAddress;
  card: {
    token: string;
    brand: string;
    lastFour: string;
    installments: number;
  };
  idempotencyKey?: string;
}

export class CreatePaymentUseCase {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly gateway: PaymentGateway,
    private readonly finalizeTransaction: FinalizeTransactionUseCase,
    private readonly feePolicy: FeePolicy,
    private readonly clock: Clock,
    private readonly idGenerator: IdGenerator,
  ) {}

  async execute(command: CreatePaymentCommand): Promise<Transaction> {
    const replayed = await this.findReplay(command.idempotencyKey);
    if (replayed) {
      return replayed;
    }

    // Fetched before opening the database transaction: a network round-trip
    // must never happen while holding row locks.
    const acceptance = await this.gateway.fetchAcceptanceTokens();

    const transaction = await this.reserveAndCreate(command);

    try {
      const charge = await this.gateway.charge({
        reference: transaction.reference,
        amountInCents: transaction.total.amountInCents,
        customerEmail: transaction.customer.email,
        cardToken: command.card.token,
        installments: command.card.installments,
        acceptanceToken: acceptance.acceptanceToken,
        personalDataAuthToken: acceptance.personalDataAuthToken,
      });

      transaction.attachGatewayTransactionId(charge.id);
      await this.unitOfWork.run((repositories) =>
        repositories.transactions.save(transaction),
      );

      // Card authorisation is usually still PENDING here. Only settle when the
      // gateway already knows the answer.
      if (isTerminalStatus(charge.status)) {
        return await this.finalizeTransaction.execute(
          transaction.id,
          charge.status,
          charge.statusMessage,
        );
      }
      return transaction;
    } catch (error) {
      if (error instanceof GatewayRejectedError) {
        return this.finalizeTransaction.execute(
          transaction.id,
          TransactionStatus.ERROR,
          error.message,
        );
      }
      // Indeterminate outcome: the charge may exist. Leave it PENDING and let
      // GetPaymentStatusUseCase resolve or time it out.
      throw error;
    }
  }

  private async findReplay(
    idempotencyKey: string | undefined,
  ): Promise<Transaction | null> {
    if (!idempotencyKey) {
      return null;
    }
    return this.unitOfWork.run((repositories) =>
      repositories.transactions.findByIdempotencyKey(idempotencyKey),
    );
  }

  private async reserveAndCreate(
    command: CreatePaymentCommand,
  ): Promise<Transaction> {
    return this.unitOfWork.run(async (repositories) => {
      const productIds = command.items.map((item) => item.productId);
      const products = await repositories.products.findByIds(productIds);
      const productsById = new Map<string, Product>(
        products.map((product) => [product.id, product]),
      );

      const items: TransactionItem[] = command.items.map((line) => {
        const product = productsById.get(line.productId);
        if (!product) {
          throw new ProductNotFoundError(line.productId);
        }
        // Throws InsufficientStockError before anything is persisted.
        product.reserve(line.quantity);

        return {
          productId: product.id,
          sku: product.sku,
          name: product.name,
          // The price comes from the catalog, never from the client.
          unitPriceInCents: product.price.amountInCents,
          quantity: line.quantity,
        };
      });

      const subtotal = items.reduce(
        (acc, item) =>
          acc.add(
            Money.fromCents(item.unitPriceInCents).multiply(item.quantity),
          ),
        Money.zero(),
      );
      const fees = this.feePolicy.feesFor(subtotal);

      const card: TransactionCard = {
        brand: command.card.brand,
        lastFour: command.card.lastFour,
        installments: command.card.installments,
      };

      const transaction = Transaction.create({
        id: this.idGenerator.newId(),
        reference: this.idGenerator.newReference(),
        items,
        customer: command.customer,
        deliveryAddress: command.deliveryAddress,
        card,
        baseFee: fees.baseFee,
        deliveryFee: fees.deliveryFee,
        createdAt: this.clock.now(),
      });

      await repositories.products.saveMany(products);
      await repositories.transactions.save(transaction);

      if (command.idempotencyKey) {
        await repositories.transactions.linkIdempotencyKey(
          command.idempotencyKey,
          transaction.id,
        );
      }

      return transaction;
    });
  }
}
