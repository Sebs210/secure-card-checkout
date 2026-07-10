import { FeePolicy } from '../../domain/pricing/fee-policy';
import { ProductNotFoundError } from '../../domain/shared/domain.error';
import { InMemoryUnitOfWork } from '../testing/in-memory-unit-of-work';
import { aProduct } from '../testing/test-doubles';
import { QuoteCartUseCase } from './quote-cart.use-case';

describe('QuoteCartUseCase', () => {
  let unitOfWork: InMemoryUnitOfWork;
  let useCase: QuoteCartUseCase;

  beforeEach(() => {
    unitOfWork = new InMemoryUnitOfWork();
    useCase = new QuoteCartUseCase(unitOfWork, new FeePolicy());
    unitOfWork.seedProducts(
      aProduct({ id: 'prod_1', priceInCents: 1_000_000, stock: 5 }),
      aProduct({
        id: 'prod_2',
        sku: 'MSE-002',
        priceInCents: 500_000,
        stock: 5,
      }),
    );
  });

  it('prices a single line from the catalog', async () => {
    const quote = await useCase.execute({
      items: [{ productId: 'prod_1', quantity: 2 }],
    });

    expect(quote.subtotalInCents).toBe(2_000_000);
    expect(quote.currency).toBe('COP');
  });

  it('sums multiple lines', async () => {
    const quote = await useCase.execute({
      items: [
        { productId: 'prod_1', quantity: 1 },
        { productId: 'prod_2', quantity: 3 },
      ],
    });

    expect(quote.subtotalInCents).toBe(1_000_000 + 1_500_000);
  });

  it('charges delivery below the free-shipping threshold', async () => {
    const quote = await useCase.execute({
      items: [{ productId: 'prod_1', quantity: 1 }],
    });

    expect(quote.baseFeeInCents).toBe(FeePolicy.BASE_FEE_IN_CENTS);
    expect(quote.deliveryFeeInCents).toBe(FeePolicy.DELIVERY_FEE_IN_CENTS);
    expect(quote.totalInCents).toBe(
      1_000_000 + FeePolicy.BASE_FEE_IN_CENTS + FeePolicy.DELIVERY_FEE_IN_CENTS,
    );
  });

  it('ships free at or above the threshold', async () => {
    const quote = await useCase.execute({
      items: [{ productId: 'prod_1', quantity: 20 }],
    });

    expect(quote.subtotalInCents).toBe(20_000_000);
    expect(quote.deliveryFeeInCents).toBe(0);
  });

  it('rejects an unknown product', async () => {
    await expect(
      useCase.execute({ items: [{ productId: 'ghost', quantity: 1 }] }),
    ).rejects.toThrow(ProductNotFoundError);
  });

  // Quoting is a read: the cart may hold more than is left on the shelf, and
  // the user should see the price before being told about the shortage.
  it('quotes a quantity beyond the available stock without complaining', async () => {
    const quote = await useCase.execute({
      items: [{ productId: 'prod_1', quantity: 99 }],
    });

    expect(quote.subtotalInCents).toBe(99_000_000);
  });

  it('reserves no stock', async () => {
    await useCase.execute({ items: [{ productId: 'prod_1', quantity: 2 }] });

    expect(unitOfWork.productById('prod_1').reservedStock).toBe(0);
  });

  it('quotes an empty cart as zero plus the base fee', async () => {
    const quote = await useCase.execute({ items: [] });

    expect(quote.subtotalInCents).toBe(0);
    expect(quote.totalInCents).toBe(
      FeePolicy.BASE_FEE_IN_CENTS + FeePolicy.DELIVERY_FEE_IN_CENTS,
    );
  });
});
