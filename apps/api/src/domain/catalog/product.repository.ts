import { Product } from './product';

/** Driven port. Implemented by the persistence adapter. */
export interface ProductRepository {
  findAll(): Promise<Product[]>;

  /**
   * Locks the rows for update when the underlying store supports it, so two
   * concurrent checkouts cannot both reserve the last unit.
   */
  findByIds(ids: readonly string[]): Promise<Product[]>;

  save(product: Product): Promise<void>;

  saveMany(products: readonly Product[]): Promise<void>;
}

export const PRODUCT_REPOSITORY = Symbol('ProductRepository');
