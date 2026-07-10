import { Controller, Get } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { GetCheckoutSessionUseCase } from '../../application/use-cases/get-checkout-session.use-case';
import { CheckoutSessionResponse } from './dto/responses';

@ApiTags('checkout')
@Controller('checkout')
export class CheckoutController {
  constructor(private readonly getCheckoutSession: GetCheckoutSessionUseCase) {}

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
}
