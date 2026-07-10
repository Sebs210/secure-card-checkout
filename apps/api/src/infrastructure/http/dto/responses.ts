import { ApiProperty } from '@nestjs/swagger';
import { Product } from '../../../domain/catalog/product';
import { Transaction } from '../../../domain/payment/transaction';

export class ProductResponse {
  @ApiProperty() id!: string;
  @ApiProperty() sku!: string;
  @ApiProperty() name!: string;
  @ApiProperty() description!: string;
  @ApiProperty() imageUrl!: string;
  @ApiProperty({ description: 'Price in cents. Never a float.' })
  priceInCents!: number;
  @ApiProperty({
    description: 'Units the customer may actually buy right now.',
  })
  availableStock!: number;
  @ApiProperty() isSoldOut!: boolean;

  static from(product: Product): ProductResponse {
    return {
      id: product.id,
      sku: product.sku,
      name: product.name,
      description: product.description,
      imageUrl: product.imageUrl,
      priceInCents: product.price.amountInCents,
      // Physical stock is deliberately withheld: it would let a client infer
      // how many payments are in flight.
      availableStock: product.availableStock,
      isSoldOut: product.isSoldOut,
    };
  }
}

export class PaymentResponse {
  @ApiProperty() id!: string;
  @ApiProperty({ description: 'The transaction number shown to the customer.' })
  reference!: string;
  @ApiProperty({ enum: ['PENDING', 'APPROVED', 'DECLINED', 'VOIDED', 'ERROR'] })
  status!: string;
  @ApiProperty({ nullable: true }) statusMessage!: string | null;
  @ApiProperty() subtotalInCents!: number;
  @ApiProperty() baseFeeInCents!: number;
  @ApiProperty() deliveryFeeInCents!: number;
  @ApiProperty() totalInCents!: number;
  @ApiProperty() currency!: string;
  @ApiProperty() cardBrand!: string;
  @ApiProperty() cardLastFour!: string;
  @ApiProperty() installments!: number;
  @ApiProperty() createdAt!: string;
  @ApiProperty({ nullable: true }) finalizedAt!: string | null;

  static from(transaction: Transaction): PaymentResponse {
    return {
      id: transaction.id,
      reference: transaction.reference,
      status: transaction.status,
      statusMessage: transaction.statusMessage,
      subtotalInCents: transaction.subtotal.amountInCents,
      baseFeeInCents: transaction.baseFee.amountInCents,
      deliveryFeeInCents: transaction.deliveryFee.amountInCents,
      totalInCents: transaction.total.amountInCents,
      currency: transaction.total.currency,
      cardBrand: transaction.card.brand,
      cardLastFour: transaction.card.lastFour,
      installments: transaction.card.installments,
      createdAt: transaction.createdAt.toISOString(),
      finalizedAt: transaction.finalizedAt?.toISOString() ?? null,
      // The gateway's transaction id is intentionally not exposed.
    };
  }
}

export class CartQuoteResponse {
  @ApiProperty() subtotalInCents!: number;
  @ApiProperty() baseFeeInCents!: number;
  @ApiProperty() deliveryFeeInCents!: number;
  @ApiProperty() totalInCents!: number;
  @ApiProperty({ example: 'COP' }) currency!: string;
}

export class CheckoutSessionResponse {
  @ApiProperty() tokenizationUrl!: string;
  @ApiProperty({
    description: 'Public key. Only authorises card tokenization.',
  })
  publicKey!: string;
  @ApiProperty() acceptanceToken!: string;
  @ApiProperty() termsPermalink!: string;
  @ApiProperty() personalDataAuthToken!: string;
  @ApiProperty() personalDataPermalink!: string;
}
