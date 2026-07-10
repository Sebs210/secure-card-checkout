import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Post,
} from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { GetCheckoutSessionUseCase } from '../../application/use-cases/get-checkout-session.use-case';
import { QuoteCartUseCase } from '../../application/use-cases/quote-cart.use-case';
import { QuoteCartDto } from './dto/quote-cart.dto';
import { CartQuoteResponse, CheckoutSessionResponse } from './dto/responses';

@ApiTags('checkout')
@Controller('checkout')
export class CheckoutController {
  constructor(
    private readonly getCheckoutSession: GetCheckoutSessionUseCase,
    private readonly quoteCart: QuoteCartUseCase,
  ) {}

  @Get('session')
  @ApiOperation({
    summary: 'Everything the app needs to tokenize a card',
    description:
      'The app ships with no gateway URL or key baked in. Rotating a provider key therefore never requires a new app release.',
  })
  @ApiOkResponse({ type: CheckoutSessionResponse })
  async session(): Promise<CheckoutSessionResponse> {
    return this.getCheckoutSession.execute();
  }

  @Post('quote')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Price a cart, including fees, without reserving stock',
    description:
      'Lets the payment summary show real amounts before the user commits, instead of the app reimplementing the fee policy and drifting from it.',
  })
  @ApiOkResponse({ type: CartQuoteResponse })
  async quote(@Body() dto: QuoteCartDto): Promise<CartQuoteResponse> {
    return this.quoteCart.execute({ items: dto.items });
  }
}
