import { Product } from '../../domain/catalog/product';
import { UnitOfWork } from '../ports/unit-of-work.port';

export class ListProductsUseCase {
  constructor(private readonly unitOfWork: UnitOfWork) {}

  async execute(): Promise<Product[]> {
    return this.unitOfWork.run((repositories) =>
      repositories.products.findAll(),
    );
  }
}
