import { Product } from '../../domain/catalog/product';
import { Clock } from '../ports/clock.port';
import { IdGenerator } from '../ports/id-generator.port';

export class FixedClock implements Clock {
  constructor(private current: Date) {}

  now(): Date {
    return new Date(this.current);
  }

  advanceBy(milliseconds: number): void {
    this.current = new Date(this.current.getTime() + milliseconds);
  }
}

export class SequentialIdGenerator implements IdGenerator {
  private idCount = 0;
  private referenceCount = 0;

  newId(): string {
    this.idCount += 1;
    return `id_${this.idCount}`;
  }

  newReference(): string {
    this.referenceCount += 1;
    return `REF-${this.referenceCount}`;
  }
}

export const aProduct = (
  overrides: Partial<{
    id: string;
    sku: string;
    name: string;
    priceInCents: number;
    stock: number;
    reservedStock: number;
  }> = {},
): Product =>
  Product.rehydrate({
    id: 'prod_1',
    sku: 'KBD-001',
    name: 'Mechanical Keyboard',
    description: 'Hot-swappable, 75% layout',
    imageUrl: 'keyboard.png',
    priceInCents: 10_000_000,
    stock: 5,
    reservedStock: 0,
    ...overrides,
  });

export const aCustomer = () => ({
  email: 'buyer@example.com',
  fullName: 'Ada Lovelace',
  phoneNumber: '3001234567',
  legalId: '1020304050',
});

export const anAddress = () => ({
  addressLine: 'Cra 7 # 71-21',
  city: 'Bogota',
  region: 'Cundinamarca',
  postalCode: '110231',
});

export const aCard = () => ({
  token: 'tok_test_123',
  brand: 'VISA',
  lastFour: '4242',
  installments: 1,
});
