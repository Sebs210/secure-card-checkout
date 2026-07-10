import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  HttpStatus,
  Param,
  Post,
} from '@nestjs/common';
import {
  ApiCreatedResponse,
  ApiHeader,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { CreatePaymentUseCase } from '../../application/use-cases/create-payment.use-case';
import { GetPaymentStatusUseCase } from '../../application/use-cases/get-payment-status.use-case';
import {
  GatewayEventOutcome,
  HandleGatewayEventUseCase,
} from '../../application/use-cases/handle-gateway-event.use-case';
import { CreatePaymentDto } from './dto/create-payment.dto';
import { PaymentResponse } from './dto/responses';

@ApiTags('payments')
@Controller('payments')
export class PaymentsController {
  constructor(
    private readonly createPayment: CreatePaymentUseCase,
    private readonly getPaymentStatus: GetPaymentStatusUseCase,
    private readonly handleGatewayEvent: HandleGatewayEventUseCase,
  ) {}

  @Post()
  @ApiOperation({
    summary: 'Reserve stock, open a PENDING transaction and charge the card',
    description:
      'The order total is computed from the catalog; no amount is accepted from the client. The response is usually PENDING — poll GET /payments/{id} for the outcome.',
  })
  @ApiHeader({
    name: 'Idempotency-Key',
    required: false,
    description:
      'Replaying a request with the same key returns the original transaction instead of charging twice.',
  })
  @ApiCreatedResponse({ type: PaymentResponse })
  async create(
    @Body() dto: CreatePaymentDto,
    @Headers('idempotency-key') idempotencyKey?: string,
  ): Promise<PaymentResponse> {
    const transaction = await this.createPayment.execute({
      items: dto.items,
      customer: dto.customer,
      deliveryAddress: dto.deliveryAddress,
      card: dto.card,
      idempotencyKey: idempotencyKey || undefined,
    });
    return PaymentResponse.from(transaction);
  }

  @Get(':id')
  @ApiOperation({
    summary:
      'Read a transaction, reconciling it against the gateway if pending',
  })
  @ApiOkResponse({ type: PaymentResponse })
  async status(@Param('id') id: string): Promise<PaymentResponse> {
    const transaction = await this.getPaymentStatus.execute(id);
    return PaymentResponse.from(transaction);
  }

  @Post('webhook')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Inbound gateway event',
    description:
      'Rejects any event whose checksum does not verify. Everything else is acknowledged, because a non-2xx makes the gateway retry.',
  })
  async webhook(
    @Body() rawEvent: unknown,
  ): Promise<{ outcome: GatewayEventOutcome }> {
    const outcome = await this.handleGatewayEvent.execute(rawEvent);
    return { outcome };
  }
}
