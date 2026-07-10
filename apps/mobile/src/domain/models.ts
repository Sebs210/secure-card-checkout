export interface Product {
  id: string;
  sku: string;
  name: string;
  description: string;
  /** Key into the bundled image map, not a remote URL. */
  imageUrl: string;
  priceInCents: number;
  availableStock: number;
  isSoldOut: boolean;
}

export interface CartLine {
  productId: string;
  quantity: number;
}

export interface Customer {
  email: string;
  fullName: string;
  phoneNumber: string;
  legalId: string;
}

export interface DeliveryAddress {
  addressLine: string;
  city: string;
  region: string;
  postalCode: string;
}

export const PaymentStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  DECLINED: 'DECLINED',
  VOIDED: 'VOIDED',
  ERROR: 'ERROR',
} as const;

export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];

export const isTerminalPaymentStatus = (status: PaymentStatus): boolean =>
  status !== PaymentStatus.PENDING;

export interface Payment {
  id: string;
  reference: string;
  status: PaymentStatus;
  statusMessage: string | null;
  subtotalInCents: number;
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  totalInCents: number;
  currency: string;
  cardBrand: string;
  cardLastFour: string;
  installments: number;
  createdAt: string;
  finalizedAt: string | null;
}

export interface CartQuote {
  subtotalInCents: number;
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  totalInCents: number;
  currency: string;
}

export interface CheckoutSession {
  tokenizationUrl: string;
  publicKey: string;
  acceptanceToken: string;
  termsPermalink: string;
  personalDataAuthToken: string;
  personalDataPermalink: string;
}

/**
 * What the app is allowed to remember about a card once it has been tokenized.
 * The PAN and the CVV are deliberately absent: they exist only inside the card
 * form's local state and are gone the moment it unmounts.
 */
export interface TokenizedCard {
  token: string;
  brand: string;
  lastFour: string;
  installments: number;
}
