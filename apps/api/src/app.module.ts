import { Module } from '@nestjs/common';
import { APP_FILTER } from '@nestjs/core';
import { ConfigModule, ConfigService } from '@nestjs/config';

import { Clock, CLOCK } from './application/ports/clock.port';
import {
  ID_GENERATOR,
  IdGenerator,
} from './application/ports/id-generator.port';
import {
  PAYMENT_GATEWAY,
  PaymentGateway,
} from './application/ports/payment-gateway.port';
import {
  UNIT_OF_WORK,
  UnitOfWork,
} from './application/ports/unit-of-work.port';
import { CreatePaymentUseCase } from './application/use-cases/create-payment.use-case';
import { FinalizeTransactionUseCase } from './application/use-cases/finalize-transaction.use-case';
import { GetCheckoutSessionUseCase } from './application/use-cases/get-checkout-session.use-case';
import { GetPaymentStatusUseCase } from './application/use-cases/get-payment-status.use-case';
import { HandleGatewayEventUseCase } from './application/use-cases/handle-gateway-event.use-case';
import { ListProductsUseCase } from './application/use-cases/list-products.use-case';
import { QuoteCartUseCase } from './application/use-cases/quote-cart.use-case';
import { FeePolicy } from './domain/pricing/fee-policy';

import {
  Environment,
  loadEnvironment,
} from './infrastructure/config/environment';
import { HttpCardGatewayAdapter } from './infrastructure/gateway/http-card-gateway.adapter';
import { SignatureService } from './infrastructure/gateway/signature.service';
import { CheckoutController } from './infrastructure/http/checkout.controller';
import { DomainExceptionFilter } from './infrastructure/http/domain-exception.filter';
import { HealthController } from './infrastructure/http/health.controller';
import { PaymentsController } from './infrastructure/http/payments.controller';
import { ProductsController } from './infrastructure/http/products.controller';
import { PrismaUnitOfWork } from './infrastructure/persistence/prisma/prisma-unit-of-work';
import { PrismaService } from './infrastructure/persistence/prisma/prisma.service';
import { CryptoIdGenerator } from './infrastructure/system/crypto-id-generator';
import { SystemClock } from './infrastructure/system/system-clock';

type Config = ConfigService<Environment, true>;

/**
 * The composition root: the one place that decides which concrete adapter
 * satisfies each port. Nothing under `domain/` or `application/` is aware that
 * Nest, Prisma or HTTP exist.
 */
@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      cache: true,
      // Fails the boot rather than the first charge.
      validate: loadEnvironment,
    }),
  ],
  controllers: [
    HealthController,
    ProductsController,
    CheckoutController,
    PaymentsController,
  ],
  providers: [
    { provide: APP_FILTER, useClass: DomainExceptionFilter },

    FeePolicy,
    { provide: CLOCK, useClass: SystemClock },
    { provide: ID_GENERATOR, useClass: CryptoIdGenerator },

    {
      provide: PrismaService,
      inject: [ConfigService],
      useFactory: (config: Config) =>
        new PrismaService(config.get('DATABASE_URL', { infer: true })),
    },
    { provide: UNIT_OF_WORK, useClass: PrismaUnitOfWork },

    {
      provide: SignatureService,
      inject: [ConfigService],
      useFactory: (config: Config) =>
        new SignatureService(
          config.get('PAYMENT_INTEGRITY_SECRET', { infer: true }),
          config.get('PAYMENT_EVENTS_SECRET', { infer: true }),
        ),
    },
    {
      provide: PAYMENT_GATEWAY,
      inject: [ConfigService, SignatureService],
      useFactory: (config: Config, signatures: SignatureService) =>
        new HttpCardGatewayAdapter(
          {
            baseUrl: config.get('PAYMENT_API_URL', { infer: true }),
            publicKey: config.get('PAYMENT_PUBLIC_KEY', { infer: true }),
            privateKey: config.get('PAYMENT_PRIVATE_KEY', { infer: true }),
            timeoutMs: config.get('GATEWAY_TIMEOUT_MS', { infer: true }),
          },
          signatures,
        ),
    },

    {
      provide: FinalizeTransactionUseCase,
      inject: [UNIT_OF_WORK, CLOCK, ID_GENERATOR],
      useFactory: (unitOfWork: UnitOfWork, clock: Clock, ids: IdGenerator) =>
        new FinalizeTransactionUseCase(unitOfWork, clock, ids),
    },
    {
      provide: CreatePaymentUseCase,
      inject: [
        UNIT_OF_WORK,
        PAYMENT_GATEWAY,
        FinalizeTransactionUseCase,
        FeePolicy,
        CLOCK,
        ID_GENERATOR,
      ],
      useFactory: (
        unitOfWork: UnitOfWork,
        gateway: PaymentGateway,
        finalize: FinalizeTransactionUseCase,
        feePolicy: FeePolicy,
        clock: Clock,
        ids: IdGenerator,
      ) =>
        new CreatePaymentUseCase(
          unitOfWork,
          gateway,
          finalize,
          feePolicy,
          clock,
          ids,
        ),
    },
    {
      provide: GetPaymentStatusUseCase,
      inject: [
        UNIT_OF_WORK,
        PAYMENT_GATEWAY,
        FinalizeTransactionUseCase,
        CLOCK,
      ],
      useFactory: (
        unitOfWork: UnitOfWork,
        gateway: PaymentGateway,
        finalize: FinalizeTransactionUseCase,
        clock: Clock,
      ) => new GetPaymentStatusUseCase(unitOfWork, gateway, finalize, clock),
    },
    {
      provide: HandleGatewayEventUseCase,
      inject: [UNIT_OF_WORK, PAYMENT_GATEWAY, FinalizeTransactionUseCase],
      useFactory: (
        unitOfWork: UnitOfWork,
        gateway: PaymentGateway,
        finalize: FinalizeTransactionUseCase,
      ) => new HandleGatewayEventUseCase(unitOfWork, gateway, finalize),
    },
    {
      provide: GetCheckoutSessionUseCase,
      inject: [PAYMENT_GATEWAY],
      useFactory: (gateway: PaymentGateway) =>
        new GetCheckoutSessionUseCase(gateway),
    },
    {
      provide: ListProductsUseCase,
      inject: [UNIT_OF_WORK],
      useFactory: (unitOfWork: UnitOfWork) =>
        new ListProductsUseCase(unitOfWork),
    },
    {
      provide: QuoteCartUseCase,
      inject: [UNIT_OF_WORK, FeePolicy],
      useFactory: (unitOfWork: UnitOfWork, feePolicy: FeePolicy) =>
        new QuoteCartUseCase(unitOfWork, feePolicy),
    },
  ],
})
export class AppModule {}
