import { TransactionItem } from '../payment/transaction';
import { Delivery, DeliveryStatus } from './delivery';

const CREATED_AT = new Date('2026-07-10T12:00:00.000Z');

const items: TransactionItem[] = [
  {
    productId: 'prod_1',
    sku: 'KBD-001',
    name: 'Mechanical Keyboard',
    unitPriceInCents: 1_000_000,
    quantity: 2,
  },
  {
    productId: 'prod_2',
    sku: 'MSE-002',
    name: 'Wireless Mouse',
    unitPriceInCents: 500_000,
    quantity: 3,
  },
];

const makeDelivery = (): Delivery =>
  Delivery.create({
    id: 'del_1',
    transactionId: 'txn_1',
    customer: {
      email: 'buyer@example.com',
      fullName: 'Ada Lovelace',
      phoneNumber: '3001234567',
      legalId: '1020304050',
    },
    address: {
      addressLine: 'Cra 7 # 71-21',
      city: 'Bogota',
      region: 'Cundinamarca',
      postalCode: '110231',
    },
    items,
    createdAt: CREATED_AT,
  });

describe('Delivery', () => {
  it('is born ASSIGNED to the customer who paid', () => {
    const delivery = makeDelivery();
    expect(delivery.status).toBe(DeliveryStatus.ASSIGNED);
    expect(delivery.customer.email).toBe('buyer@example.com');
    expect(delivery.transactionId).toBe('txn_1');
  });

  it('sums the units across every line item', () => {
    expect(makeDelivery().totalUnits).toBe(5);
  });

  it('copies the item list so later mutation of the input cannot corrupt it', () => {
    const mutable = [...items];
    const delivery = Delivery.create({
      id: 'del_2',
      transactionId: 'txn_2',
      customer: makeDelivery().customer,
      address: makeDelivery().address,
      items: mutable,
      createdAt: CREATED_AT,
    });
    mutable.pop();
    expect(delivery.items).toHaveLength(2);
  });

  it('round-trips through a snapshot', () => {
    const delivery = makeDelivery();
    expect(Delivery.rehydrate(delivery.toSnapshot()).toSnapshot()).toEqual(
      delivery.toSnapshot(),
    );
  });
});
