export const CardBrand = {
  VISA: 'VISA',
  MASTERCARD: 'MASTERCARD',
  UNKNOWN: 'UNKNOWN',
} as const;

export type CardBrand = (typeof CardBrand)[keyof typeof CardBrand];

/** Only these two are accepted by the payment provider's sandbox. */
export type SupportedBrand = Exclude<CardBrand, 'UNKNOWN'>;

export const digitsOnly = (value: string): string => value.replace(/\D/g, '');

/**
 * Mastercard owns 51-55 plus the 2221-2720 range it was allocated in 2017.
 * Getting the second range wrong silently shows a Visa logo on a Mastercard.
 */
export function detectBrand(cardNumber: string): CardBrand {
  const digits = digitsOnly(cardNumber);

  if (/^4/.test(digits)) {
    return CardBrand.VISA;
  }
  if (/^5[1-5]/.test(digits)) {
    return CardBrand.MASTERCARD;
  }
  if (/^2/.test(digits) && digits.length >= 4) {
    const prefix = Number(digits.slice(0, 4));
    if (prefix >= 2221 && prefix <= 2720) {
      return CardBrand.MASTERCARD;
    }
  }
  return CardBrand.UNKNOWN;
}

/** Both supported brands are 16 digits with a 3-digit CVV. */
export const cardNumberLength = (brand: CardBrand): number =>
  brand === CardBrand.UNKNOWN ? 19 : 16;

export const cvvLength = (_brand: CardBrand): number => 3;

/**
 * The Luhn checksum. It catches single-digit typos and most transpositions,
 * which is what it exists for — it says nothing about whether the card exists.
 */
export function passesLuhn(cardNumber: string): boolean {
  const digits = digitsOnly(cardNumber);
  if (digits.length < 12) {
    return false;
  }

  let sum = 0;
  let double = false;

  for (let i = digits.length - 1; i >= 0; i -= 1) {
    let digit = digits.charCodeAt(i) - 48;
    if (double) {
      digit *= 2;
      if (digit > 9) {
        digit -= 9;
      }
    }
    sum += digit;
    double = !double;
  }
  // `sum > 0` rejects an all-zero PAN, which satisfies the checksum trivially.
  return sum > 0 && sum % 10 === 0;
}

export const formatCardNumber = (cardNumber: string): string =>
  digitsOnly(cardNumber)
    .slice(0, 19)
    .replace(/(\d{4})(?=\d)/g, '$1 ')
    .trim();

export function formatExpiry(value: string): string {
  const digits = digitsOnly(value).slice(0, 4);
  if (digits.length <= 2) {
    return digits;
  }
  return `${digits.slice(0, 2)}/${digits.slice(2)}`;
}

export interface ParsedExpiry {
  month: number;
  year: number;
}

export function parseExpiry(value: string): ParsedExpiry | null {
  const digits = digitsOnly(value);
  if (digits.length !== 4) {
    return null;
  }
  const month = Number(digits.slice(0, 2));
  const year = 2000 + Number(digits.slice(2));

  if (month < 1 || month > 12) {
    return null;
  }
  return { month, year };
}

/**
 * A card is valid through the last day of its expiry month, so `now` is
 * compared against the first day of the *following* month.
 */
export function isExpiryInFuture(value: string, now: Date): boolean {
  const parsed = parseExpiry(value);
  if (!parsed) {
    return false;
  }
  const firstOfNextMonth = new Date(Date.UTC(parsed.year, parsed.month, 1));
  return now.getTime() < firstOfNextMonth.getTime();
}

export interface CardFormValues {
  number: string;
  holder: string;
  expiry: string;
  cvv: string;
  installments: number;
}

export type CardFieldError =
  | 'REQUIRED'
  | 'INCOMPLETE'
  | 'INVALID_NUMBER'
  | 'UNSUPPORTED_BRAND'
  | 'EXPIRED'
  | 'INVALID_EXPIRY'
  | 'INVALID_CVV'
  | 'INVALID_HOLDER'
  | 'INVALID_INSTALLMENTS';

export type CardFormErrors = Partial<
  Record<keyof CardFormValues, CardFieldError>
>;

export const MAX_INSTALLMENTS = 36;

export function validateCardForm(
  values: CardFormValues,
  now: Date,
): CardFormErrors {
  const errors: CardFormErrors = {};
  const digits = digitsOnly(values.number);
  const brand = detectBrand(digits);

  if (digits.length === 0) {
    errors.number = 'REQUIRED';
  } else if (brand === CardBrand.UNKNOWN) {
    errors.number = 'UNSUPPORTED_BRAND';
  } else if (digits.length < cardNumberLength(brand)) {
    errors.number = 'INCOMPLETE';
  } else if (!passesLuhn(digits)) {
    errors.number = 'INVALID_NUMBER';
  }

  const holder = values.holder.trim();
  if (holder.length === 0) {
    errors.holder = 'REQUIRED';
  } else if (holder.length < 3 || !/^[\p{L}\s.'-]+$/u.test(holder)) {
    errors.holder = 'INVALID_HOLDER';
  }

  if (values.expiry.length === 0) {
    errors.expiry = 'REQUIRED';
  } else if (!parseExpiry(values.expiry)) {
    errors.expiry = 'INVALID_EXPIRY';
  } else if (!isExpiryInFuture(values.expiry, now)) {
    errors.expiry = 'EXPIRED';
  }

  const cvv = digitsOnly(values.cvv);
  if (cvv.length === 0) {
    errors.cvv = 'REQUIRED';
  } else if (cvv.length !== cvvLength(brand)) {
    errors.cvv = 'INVALID_CVV';
  }

  if (
    !Number.isInteger(values.installments) ||
    values.installments < 1 ||
    values.installments > MAX_INSTALLMENTS
  ) {
    errors.installments = 'INVALID_INSTALLMENTS';
  }

  return errors;
}

export const isCardFormValid = (values: CardFormValues, now: Date): boolean =>
  Object.keys(validateCardForm(values, now)).length === 0;

export const lastFourOf = (cardNumber: string): string =>
  digitsOnly(cardNumber).slice(-4);

/** What the user sees on the summary screen. The PAN is never shown again. */
export const maskCardNumber = (cardNumber: string): string =>
  `•••• ${lastFourOf(cardNumber)}`;
