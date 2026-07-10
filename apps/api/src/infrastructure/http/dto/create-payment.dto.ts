import { ApiProperty } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsNotEmpty,
  IsString,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class PaymentItemDto {
  @ApiProperty({ example: 'prod_keyboard' })
  @IsString()
  @IsNotEmpty()
  productId!: string;

  @ApiProperty({ example: 2, minimum: 1, maximum: 50 })
  @IsInt()
  @Min(1)
  @Max(50)
  quantity!: number;
}

export class CustomerDto {
  @ApiProperty({ example: 'buyer@example.com' })
  @IsEmail()
  email!: string;

  @ApiProperty({ example: 'Ada Lovelace' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(120)
  fullName!: string;

  @ApiProperty({ example: '3001234567' })
  @Matches(/^\d{7,15}$/, { message: 'phoneNumber must be 7 to 15 digits' })
  phoneNumber!: string;

  @ApiProperty({ example: '1020304050' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  legalId!: string;
}

export class DeliveryAddressDto {
  @ApiProperty({ example: 'Cra 7 # 71-21' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  addressLine!: string;

  @ApiProperty({ example: 'Bogota' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  city!: string;

  @ApiProperty({ example: 'Cundinamarca' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(80)
  region!: string;

  @ApiProperty({ example: '110231' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(20)
  postalCode!: string;
}

/**
 * The card arrives already tokenized by the mobile app against the provider's
 * public key. The raw PAN and CVV never reach this server, which keeps it out
 * of PCI-DSS scope — do not add fields for them.
 */
export class CardDto {
  @ApiProperty({ example: 'tok_stagtest_1_BBb749EAB32e97a2D058Dd538a608301' })
  @IsString()
  @IsNotEmpty()
  @MaxLength(200)
  token!: string;

  @ApiProperty({ example: 'VISA', enum: ['VISA', 'MASTERCARD'] })
  @IsIn(['VISA', 'MASTERCARD'])
  brand!: string;

  @ApiProperty({ example: '4242' })
  @Matches(/^\d{4}$/, { message: 'lastFour must be exactly 4 digits' })
  lastFour!: string;

  @ApiProperty({ example: 1, minimum: 1, maximum: 36 })
  @IsInt()
  @Min(1)
  @Max(36)
  installments!: number;
}

export class CreatePaymentDto {
  @ApiProperty({ type: [PaymentItemDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(20)
  @ValidateNested({ each: true })
  @Type(() => PaymentItemDto)
  items!: PaymentItemDto[];

  @ApiProperty({ type: CustomerDto })
  @ValidateNested()
  @Type(() => CustomerDto)
  customer!: CustomerDto;

  @ApiProperty({ type: DeliveryAddressDto })
  @ValidateNested()
  @Type(() => DeliveryAddressDto)
  deliveryAddress!: DeliveryAddressDto;

  @ApiProperty({ type: CardDto })
  @ValidateNested()
  @Type(() => CardDto)
  card!: CardDto;
}
