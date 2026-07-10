import { INestApplication, ValidationPipe } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';

import { GatewayEventVerificationError } from '../../application/application.error';
import { CreatePaymentUseCase } from '../../application/use-cases/create-payment.use-case';
import { GetCheckoutSessionUseCase } from '../../application/use-cases/get-checkout-session.use-case';
import { GetPaymentStatusUseCase } from '../../application/use-cases/get-payment-status.use-case';
import {
  GatewayEventOutcome,
  HandleGatewayEventUseCase,
} from '../../application/use-cases/handle-gateway-event.use-case';
import { ListProductsUseCase } from '../../application/use-cases/list-products.use-case';
import { QuoteCartUseCase } from '../../application/use-cases/quote-cart.use-case';
import { Product } from '../../domain/catalog/product';
import { Transaction } from '../../domain/payment/transaction';
import { TransactionStatus } from '../../domain/payment/transaction-status';
import {
  InsufficientStockError,
  ProductNotFoundError,
  TransactionNotFoundError,
} from '../../domain/shared/domain.error';
import { Money } from '../../domain/shared/money';
import { CheckoutController } from './checkout.controller';
import { DomainExceptionFilter } from './domain-exception.filter';
import { HealthController } from './health.controller';
import { PaymentsController } from './payments.controller';
import { ProductsController } from './products.controller';

const aProduct = (): Product =>
  Product.rehydrate({
    id: 'prod_1',
    sku: 'KBD-001',
    name: 'Mechanical Keyboard',
    description: 'Hot-swappable',
    imageUrl: 'keyboard',
    priceInCents: 42_990_000,
    stock: 10,
    reservedStock: 4,
  });

const aTransaction = (): Transaction => {
  const transaction = Transaction.create({
    id: 'txn_1',
    reference: 'SCC-REF-1',
    items: [
      {
        productId: 'prod_1',
        sku: 'KBD-001',
        name: 'Mechanical Keyboard',
        unitPriceInCents: 42_990_000,
        quantity: 1,
      },
    ],
    customer: {
      email: 'buyer@example.com',
      fullName: 'Ada Lovelace',
      phoneNumber: '3001234567',
      legalId: '1020304050',
    },
    deliveryAddress: {
      addressLine: 'Cra 7 # 71-21',
      city: 'Bogota',
      region: 'Cundinamarca',
      postalCode: '110231',
    },
    card: { brand: 'VISA', lastFour: '4242', installments: 1 },
    baseFee: Money.fromCents(150_000),
    deliveryFee: Money.zero(),
    createdAt: new Date('2026-07-10T12:00:00.000Z'),
  });
  transaction.attachGatewayTransactionId('gw_secret_id');
  return transaction;
};

const validPaymentBody = {
  items: [{ productId: 'prod_1', quantity: 1 }],
  customer: {
    email: 'buyer@example.com',
    fullName: 'Ada Lovelace',
    phoneNumber: '3001234567',
    legalId: '1020304050',
  },
  deliveryAddress: {
    addressLine: 'Cra 7 # 71-21',
    city: 'Bogota',
    region: 'Cundinamarca',
    postalCode: '110231',
  },
  card: {
    token: 'tok_test_1',
    brand: 'VISA',
    lastFour: '4242',
    installments: 1,
  },
};

describe('HTTP layer', () => {
  let app: INestApplication;
  let listProducts: { execute: jest.Mock };
  let createPayment: { execute: jest.Mock };
  let getPaymentStatus: { execute: jest.Mock };
  let handleGatewayEvent: { execute: jest.Mock };
  let getCheckoutSession: { execute: jest.Mock };
  let quoteCart: { execute: jest.Mock };

  beforeEach(async () => {
    listProducts = { execute: jest.fn() };
    createPayment = { execute: jest.fn() };
    getPaymentStatus = { execute: jest.fn() };
    handleGatewayEvent = { execute: jest.fn() };
    getCheckoutSession = { execute: jest.fn() };
    quoteCart = { execute: jest.fn() };

    const moduleRef = await Test.createTestingModule({
      controllers: [
        HealthController,
        ProductsController,
        CheckoutController,
        PaymentsController,
      ],
      providers: [
        { provide: APP_FILTER, useClass: DomainExceptionFilter },
        { provide: ListProductsUseCase, useValue: listProducts },
        { provide: CreatePaymentUseCase, useValue: createPayment },
        { provide: GetPaymentStatusUseCase, useValue: getPaymentStatus },
        { provide: HandleGatewayEventUseCase, useValue: handleGatewayEvent },
        { provide: GetCheckoutSessionUseCase, useValue: getCheckoutSession },
        { provide: QuoteCartUseCase, useValue: quoteCart },
      ],
    }).compile();

    app = moduleRef.createNestApplication();
    // The exception filter logs every domain error by design; silence it so a
    // passing suite does not look like a failing one.
    app.useLogger(false);
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });

  afterEach(async () => {
    await app.close();
  });

  describe('GET /health', () => {
    it('reports liveness', async () => {
      const response = await request(app.getHttpServer())
        .get('/health')
        .expect(200);
      expect(response.body.status).toBe('ok');
    });
  });

  describe('GET /products', () => {
    it('returns the catalog', async () => {
      listProducts.execute.mockResolvedValue([aProduct()]);

      const response = await request(app.getHttpServer())
        .get('/products')
        .expect(200);

      expect(response.body).toEqual([
        {
          id: 'prod_1',
          sku: 'KBD-001',
          name: 'Mechanical Keyboard',
          description: 'Hot-swappable',
          imageUrl: 'keyboard',
          priceInCents: 42_990_000,
          availableStock: 6,
          isSoldOut: false,
        },
      ]);
    });

    // Physical stock would let a client infer how many payments are in flight.
    it('exposes available stock but never physical or reserved stock', async () => {
      listProducts.execute.mockResolvedValue([aProduct()]);

      const response = await request(app.getHttpServer()).get('/products');

      expect(response.body[0]).not.toHaveProperty('stock');
      expect(response.body[0]).not.toHaveProperty('reservedStock');
    });
  });

  describe('GET /checkout/session', () => {
    it('returns the tokenization configuration', async () => {
      getCheckoutSession.execute.mockResolvedValue({
        tokenizationUrl: 'https://gateway.test/v1/tokens/cards',
        publicKey: 'pub_test',
        acceptanceToken: 'acceptance',
        termsPermalink: 'https://terms',
        personalDataAuthToken: 'personal',
        personalDataPermalink: 'https://personal',
      });

      const response = await request(app.getHttpServer())
        .get('/checkout/session')
        .expect(200);

      expect(response.body.publicKey).toBe('pub_test');
    });
  });

  describe('POST /checkout/quote', () => {
    it('prices the cart without reserving stock', async () => {
      quoteCart.execute.mockResolvedValue({
        subtotalInCents: 42_990_000,
        baseFeeInCents: 150_000,
        deliveryFeeInCents: 800_000,
        totalInCents: 43_940_000,
        currency: 'COP',
      });

      const response = await request(app.getHttpServer())
        .post('/checkout/quote')
        .send({ items: [{ productId: 'prod_1', quantity: 1 }] })
        .expect(200);

      expect(response.body.totalInCents).toBe(43_940_000);
    });

    it('accepts an empty cart', async () => {
      quoteCart.execute.mockResolvedValue({
        subtotalInCents: 0,
        baseFeeInCents: 150_000,
        deliveryFeeInCents: 800_000,
        totalInCents: 950_000,
        currency: 'COP',
      });

      await request(app.getHttpServer())
        .post('/checkout/quote')
        .send({ items: [] })
        .expect(200);
    });

    it('rejects a malformed line', async () => {
      await request(app.getHttpServer())
        .post('/checkout/quote')
        .send({ items: [{ productId: 'prod_1', quantity: 0 }] })
        .expect(400);
    });
  });

  describe('POST /payments', () => {
    it('creates the payment and returns the transaction number', async () => {
      createPayment.execute.mockResolvedValue(aTransaction());

      const response = await request(app.getHttpServer())
        .post('/payments')
        .send(validPaymentBody)
        .expect(201);

      expect(response.body).toMatchObject({
        id: 'txn_1',
        reference: 'SCC-REF-1',
        status: TransactionStatus.PENDING,
        subtotalInCents: 42_990_000,
        totalInCents: 43_140_000,
        currency: 'COP',
        cardBrand: 'VISA',
        cardLastFour: '4242',
      });
    });

    it('never leaks the gateway transaction id to the client', async () => {
      createPayment.execute.mockResolvedValue(aTransaction());

      const response = await request(app.getHttpServer())
        .post('/payments')
        .send(validPaymentBody);

      expect(JSON.stringify(response.body)).not.toContain('gw_secret_id');
    });

    it('passes the Idempotency-Key header through to the use case', async () => {
      createPayment.execute.mockResolvedValue(aTransaction());

      await request(app.getHttpServer())
        .post('/payments')
        .set('Idempotency-Key', 'key-1')
        .send(validPaymentBody);

      expect(createPayment.execute).toHaveBeenCalledWith(
        expect.objectContaining({ idempotencyKey: 'key-1' }),
      );
    });

    it('treats a missing Idempotency-Key as undefined, not as an empty string', async () => {
      createPayment.execute.mockResolvedValue(aTransaction());

      await request(app.getHttpServer())
        .post('/payments')
        .send(validPaymentBody);

      expect(createPayment.execute).toHaveBeenCalledWith(
        expect.objectContaining({ idempotencyKey: undefined }),
      );
    });

    describe('validation', () => {
      const post = (body: object) =>
        request(app.getHttpServer()).post('/payments').send(body);

      it('rejects an empty cart', async () => {
        await post({ ...validPaymentBody, items: [] }).expect(400);
      });

      it('rejects a non-positive quantity', async () => {
        await post({
          ...validPaymentBody,
          items: [{ productId: 'prod_1', quantity: 0 }],
        }).expect(400);
      });

      it('rejects a malformed email', async () => {
        await post({
          ...validPaymentBody,
          customer: { ...validPaymentBody.customer, email: 'not-an-email' },
        }).expect(400);
      });

      it('rejects a card brand outside the supported set', async () => {
        await post({
          ...validPaymentBody,
          card: { ...validPaymentBody.card, brand: 'AMEX' },
        }).expect(400);
      });

      it('rejects last four digits that are not four digits', async () => {
        await post({
          ...validPaymentBody,
          card: { ...validPaymentBody.card, lastFour: '424' },
        }).expect(400);
      });

      // Accepting an amount from the client would let it set its own price.
      it('rejects an unknown field such as a client-supplied amount', async () => {
        await post({ ...validPaymentBody, totalInCents: 1 }).expect(400);
      });

      it('rejects a raw card number smuggled into the card object', async () => {
        await post({
          ...validPaymentBody,
          card: { ...validPaymentBody.card, number: '4242424242424242' },
        }).expect(400);
      });

      it('never reaches the use case when validation fails', async () => {
        await post({ ...validPaymentBody, items: [] });
        expect(createPayment.execute).not.toHaveBeenCalled();
      });
    });
  });

  describe('GET /payments/:id', () => {
    it('returns the transaction status', async () => {
      getPaymentStatus.execute.mockResolvedValue(aTransaction());

      const response = await request(app.getHttpServer())
        .get('/payments/txn_1')
        .expect(200);

      expect(response.body.status).toBe(TransactionStatus.PENDING);
    });
  });

  describe('POST /payments/webhook', () => {
    it('acknowledges a verified event with 200', async () => {
      handleGatewayEvent.execute.mockResolvedValue(
        GatewayEventOutcome.FINALIZED,
      );

      const response = await request(app.getHttpServer())
        .post('/payments/webhook')
        .send({ event: 'transaction.updated' })
        .expect(200);

      expect(response.body).toEqual({ outcome: 'FINALIZED' });
    });

    it('rejects an event whose checksum does not verify with 401', async () => {
      handleGatewayEvent.execute.mockRejectedValue(
        new GatewayEventVerificationError('bad checksum'),
      );

      const response = await request(app.getHttpServer())
        .post('/payments/webhook')
        .send({ event: 'transaction.updated' })
        .expect(401);

      expect(response.body.code).toBe('GATEWAY_EVENT_VERIFICATION_FAILED');
    });

    it('accepts an arbitrary event body, since the gateway owns its shape', async () => {
      handleGatewayEvent.execute.mockResolvedValue(
        GatewayEventOutcome.IGNORED_NON_TERMINAL,
      );

      await request(app.getHttpServer())
        .post('/payments/webhook')
        .send({ anything: { nested: true } })
        .expect(200);
    });
  });

  // The mobile app branches on `code`, never on the message.
  describe('domain errors become HTTP statuses', () => {
    it.each([
      [new InsufficientStockError('prod_1', 3, 1), 409, 'INSUFFICIENT_STOCK'],
      [new ProductNotFoundError('ghost'), 404, 'PRODUCT_NOT_FOUND'],
    ])('%s', async (error, status, code) => {
      createPayment.execute.mockRejectedValue(error);

      const response = await request(app.getHttpServer())
        .post('/payments')
        .send(validPaymentBody)
        .expect(status);

      expect(response.body).toMatchObject({ statusCode: status, code });
    });

    it('maps a missing transaction to 404', async () => {
      getPaymentStatus.execute.mockRejectedValue(
        new TransactionNotFoundError('ghost'),
      );

      const response = await request(app.getHttpServer())
        .get('/payments/ghost')
        .expect(404);

      expect(response.body.code).toBe('TRANSACTION_NOT_FOUND');
    });
  });
});
