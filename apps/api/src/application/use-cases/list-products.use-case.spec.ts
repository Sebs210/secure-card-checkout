import { InMemoryUnitOfWork } from '../testing/in-memory-unit-of-work';
import { aProduct } from '../testing/test-doubles';
import { ListProductsUseCase } from './list-products.use-case';

describe('ListProductsUseCase', () => {
  let unitOfWork: InMemoryUnitOfWork;
  let useCase: ListProductsUseCase;

  beforeEach(() => {
    unitOfWork = new InMemoryUnitOfWork();
    useCase = new ListProductsUseCase(unitOfWork);
  });

  it('returns an empty catalog without failing', async () => {
    await expect(useCase.execute()).resolves.toEqual([]);
  });

  it('returns every product in the catalog', async () => {
    unitOfWork.seedProducts(
      aProduct({ id: 'prod_1' }),
      aProduct({ id: 'prod_2', sku: 'MSE-002' }),
    );

    const products = await useCase.execute();

    expect(products.map((product) => product.id)).toEqual(['prod_1', 'prod_2']);
  });

  it('exposes availability so the app can render a sold-out badge', async () => {
    unitOfWork.seedProducts(aProduct({ stock: 3, reservedStock: 3 }));

    const [product] = await useCase.execute();

    expect(product.availableStock).toBe(0);
    expect(product.isSoldOut).toBe(true);
  });
});
