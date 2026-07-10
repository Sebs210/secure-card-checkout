import { API_BASE_URL } from '../app/config';
import type {
  CartQuote,
  CheckoutSession,
  Customer,
  DeliveryAddress,
  Payment,
  Product,
  TokenizedCard,
} from '../domain/models';
import { ApiError, request } from './http';

export interface CreatePaymentRequest {
  items: Array<{ productId: string; quantity: number }>;
  customer: Customer;
  deliveryAddress: DeliveryAddress;
  card: TokenizedCard;
  idempotencyKey: string;
}

export const fetchProducts = (): Promise<Product[]> =>
  request<Product[]>(`${API_BASE_URL}/products`, { retries: 2 });

export const fetchCheckoutSession = (): Promise<CheckoutSession> =>
  request<CheckoutSession>(`${API_BASE_URL}/checkout/session`, { retries: 2 });

/**
 * The server prices the cart, fees included. The app never computes a total it
 * then shows the user — that number has to be the one that gets charged.
 */
export const quoteCart = (
  items: Array<{ productId: string; quantity: number }>,
): Promise<CartQuote> =>
  request<CartQuote>(`${API_BASE_URL}/checkout/quote`, {
    method: 'POST',
    body: { items },
    retries: 2,
  });

/**
 * Not retried on the transport level: a retry could double-charge if the first
 * request reached the server. The `Idempotency-Key` is what makes an explicit
 * user-driven retry safe.
 */
export const createPayment = ({
  idempotencyKey,
  ...body
}: CreatePaymentRequest): Promise<Payment> =>
  request<Payment>(`${API_BASE_URL}/payments`, {
    method: 'POST',
    body,
    headers: { 'Idempotency-Key': idempotencyKey },
  });

export const fetchPayment = (paymentId: string): Promise<Payment> =>
  request<Payment>(`${API_BASE_URL}/payments/${paymentId}`, { retries: 2 });

export interface TokenizeCardRequest {
  session: CheckoutSession;
  number: string;
  cvv: string;
  expiryMonth: string;
  expiryYear: string;
  holder: string;
}

interface TokenizeResponse {
  data: { id: string; brand: string; last_four: string };
}

/**
 * Exchanges the raw card for a single-use token, talking to the payment
 * provider directly with the public key handed to us by `/checkout/session`.
 *
 * The PAN and the CVV therefore never touch our own backend, which keeps it out
 * of PCI-DSS scope. Our server only ever sees the token.
 */
export async function tokenizeCard({
  session,
  number,
  cvv,
  expiryMonth,
  expiryYear,
  holder,
}: TokenizeCardRequest): Promise<Omit<TokenizedCard, 'installments'>> {
  try {
    const response = await request<TokenizeResponse>(session.tokenizationUrl, {
      method: 'POST',
      headers: { Authorization: `Bearer ${session.publicKey}` },
      body: {
        number,
        cvc: cvv,
        exp_month: expiryMonth,
        exp_year: expiryYear,
        card_holder: holder,
      },
    });
    return {
      token: response.data.id,
      brand: response.data.brand,
      lastFour: response.data.last_four,
    };
  } catch (error) {
    // The sandbox rejects any card other than its two test PANs *here*, with a
    // 422 — not later at charge time. Give the user something actionable.
    if (error instanceof ApiError && error.status === 422) {
      throw new ApiError(
        'This card was rejected. In the sandbox only the documented test cards are accepted.',
        422,
        'CARD_REJECTED',
      );
    }
    throw error;
  }
}
