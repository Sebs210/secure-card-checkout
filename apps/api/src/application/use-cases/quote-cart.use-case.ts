import { Product } from '../../domain/catalog/product';
import { FeePolicy } from '../../domain/pricing/fee-policy';
import { ProductNotFoundError } from '../../domain/shared/domain.error';
import { Money } from '../../domain/shared/money';
import { UnitOfWork } from '../ports/unit-of-work.port';

export interface QuoteCartCommand {
  items: ReadonlyArray<{ productId: string; quantity: number }>;
}

export interface CartQuote {
  subtotalInCents: number;
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  totalInCents: number;
  currency: string;
}

/**
 * Prices a cart without touching stock or the gateway.
 *
 * It exists so the payment summary screen can show real fees before the user
 * commits. Without it the app would have to reimplement FeePolicy, and the two
 * copies would drift the first time the business changed the free-shipping
 * threshold — the customer would then be quoted one total and charged another.
 */
export class QuoteCartUseCase {
  constructor(
    private readonly unitOfWork: UnitOfWork,
    private readonly feePolicy: FeePolicy,
  ) {}

  async execute(command: QuoteCartCommand): Promise<CartQuote> {
    const products = await this.unitOfWork.run((repositories) =>
      repositories.products.findByIds(
        command.items.map((item) => item.productId),
      ),
    );
    const productsById = new Map<string, Product>(
      products.map((product) => [product.id, product]),
    );

    const subtotal = command.items.reduce((acc, line) => {
      const product = productsById.get(line.productId);
      if (!product) {
        throw new ProductNotFoundError(line.productId);
      }
      return acc.add(product.totalFor(line.quantity));
    }, Money.zero());

    const fees = this.feePolicy.feesFor(subtotal);
    const total = subtotal.add(fees.baseFee).add(fees.deliveryFee);

    return {
      subtotalInCents: subtotal.amountInCents,
      baseFeeInCents: fees.baseFee.amountInCents,
      deliveryFeeInCents: fees.deliveryFee.amountInCents,
      totalInCents: total.amountInCents,
      currency: total.currency,
    };
  }
}
