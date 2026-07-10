import {
  CardBrand,
  cvvLength,
  detectBrand,
  digitsOnly,
  formatCardNumber,
  formatExpiry,
  isCardFormValid,
  isExpiryInFuture,
  lastFourOf,
  maskCardNumber,
  parseExpiry,
  passesLuhn,
  validateCardForm,
  type CardFormValues,
} from './card';

const NOW = new Date('2026-07-10T12:00:00.000Z');

/** Passes Luhn and is a real sandbox card. */
const VISA = '4242424242424242';
const MASTERCARD = '5555555555554444';

const form = (overrides: Partial<CardFormValues> = {}): CardFormValues => ({
  number: VISA,
  holder: 'ADA LOVELACE',
  expiry: '0830',
  cvv: '123',
  installments: 1,
  ...overrides,
});

describe('digitsOnly', () => {
  it('strips everything that is not a digit', () => {
    expect(digitsOnly('4242 4242-4242_4242abc')).toBe('4242424242424242');
  });
});

describe('detectBrand', () => {
  it('recognises Visa by its leading 4', () => {
    expect(detectBrand('4111111111111111')).toBe(CardBrand.VISA);
    expect(detectBrand('4')).toBe(CardBrand.VISA);
  });

  it.each(['51', '52', '53', '54', '55'])(
    'recognises Mastercard prefix %s',
    prefix => {
      expect(detectBrand(`${prefix}55555555554444`)).toBe(CardBrand.MASTERCARD);
    },
  );

  // The 2221-2720 range was allocated to Mastercard in 2017. Getting it wrong
  // shows a Visa logo on a Mastercard.
  it.each(['2221', '2500', '2720'])(
    'recognises the %s series as Mastercard',
    prefix => {
      expect(detectBrand(`${prefix}000000000000`)).toBe(CardBrand.MASTERCARD);
    },
  );

  it.each(['2220', '2721'])('rejects %s, just outside the range', prefix => {
    expect(detectBrand(`${prefix}000000000000`)).toBe(CardBrand.UNKNOWN);
  });

  it('will not guess from a 2-series prefix that is still too short', () => {
    expect(detectBrand('222')).toBe(CardBrand.UNKNOWN);
  });

  it.each(['', '3782822463100005', '6011111111111117', '50'])(
    'reports %p as unknown',
    number => {
      expect(detectBrand(number)).toBe(CardBrand.UNKNOWN);
    },
  );

  it('ignores formatting', () => {
    expect(detectBrand('4242 4242 4242 4242')).toBe(CardBrand.VISA);
  });
});

describe('passesLuhn', () => {
  it.each([VISA, MASTERCARD, '4111111111111111', '5105105105105100'])(
    'accepts the valid number %s',
    number => {
      expect(passesLuhn(number)).toBe(true);
    },
  );

  it('rejects a single mistyped digit', () => {
    expect(passesLuhn('4242424242424243')).toBe(false);
  });

  it('rejects a transposition', () => {
    expect(passesLuhn('4242424242422442')).toBe(false);
  });

  it('rejects a number that is too short to be a card', () => {
    expect(passesLuhn('42424')).toBe(false);
  });

  // Sixteen zeros satisfy the checksum arithmetically; they are not a card.
  it('rejects an all-zero number', () => {
    expect(passesLuhn('0000000000000000')).toBe(false);
  });

  it('ignores formatting', () => {
    expect(passesLuhn('4242 4242 4242 4242')).toBe(true);
  });
});

describe('formatCardNumber', () => {
  it('groups digits in fours', () => {
    expect(formatCardNumber(VISA)).toBe('4242 4242 4242 4242');
  });

  it('leaves a partial group ungrouped and without a trailing space', () => {
    expect(formatCardNumber('424242')).toBe('4242 42');
    expect(formatCardNumber('4242')).toBe('4242');
  });

  it('caps at 19 digits', () => {
    expect(digitsOnly(formatCardNumber('1'.repeat(25)))).toHaveLength(19);
  });

  it('handles an empty value', () => {
    expect(formatCardNumber('')).toBe('');
  });
});

describe('formatExpiry', () => {
  it.each([
    ['0', '0'],
    ['08', '08'],
    ['083', '08/3'],
    ['0830', '08/30'],
    ['08309', '08/30'],
  ])('formats %p as %p', (input, expected) => {
    expect(formatExpiry(input)).toBe(expected);
  });
});

describe('parseExpiry', () => {
  it('reads month and full year', () => {
    expect(parseExpiry('0830')).toEqual({ month: 8, year: 2030 });
  });

  it.each(['083', '08309', ''])(
    'rejects %p, which is not four digits',
    value => {
      expect(parseExpiry(value)).toBeNull();
    },
  );

  it.each(['0030', '1330'])('rejects the impossible month in %p', value => {
    expect(parseExpiry(value)).toBeNull();
  });
});

describe('isExpiryInFuture', () => {
  // A card is valid through the last day of its expiry month.
  it('accepts the current month', () => {
    expect(isExpiryInFuture('0726', NOW)).toBe(true);
  });

  it('accepts a future month', () => {
    expect(isExpiryInFuture('0826', NOW)).toBe(true);
  });

  it('rejects last month', () => {
    expect(isExpiryInFuture('0626', NOW)).toBe(false);
  });

  it('rejects a past year', () => {
    expect(isExpiryInFuture('1225', NOW)).toBe(false);
  });

  it('rejects an unparseable value', () => {
    expect(isExpiryInFuture('99', NOW)).toBe(false);
  });

  it('handles the December-to-January rollover', () => {
    expect(isExpiryInFuture('1226', new Date('2026-12-31T23:59:59.000Z'))).toBe(
      true,
    );
    expect(isExpiryInFuture('1226', new Date('2027-01-01T00:00:00.000Z'))).toBe(
      false,
    );
  });
});

describe('cvvLength', () => {
  it('is three digits for both supported brands', () => {
    expect(cvvLength(CardBrand.VISA)).toBe(3);
    expect(cvvLength(CardBrand.MASTERCARD)).toBe(3);
  });
});

describe('validateCardForm', () => {
  it('accepts a well-formed Visa', () => {
    expect(validateCardForm(form(), NOW)).toEqual({});
    expect(isCardFormValid(form(), NOW)).toBe(true);
  });

  it('accepts a well-formed Mastercard', () => {
    expect(isCardFormValid(form({ number: MASTERCARD }), NOW)).toBe(true);
  });

  describe('number', () => {
    it('requires it', () => {
      expect(validateCardForm(form({ number: '' }), NOW).number).toBe(
        'REQUIRED',
      );
    });

    it('rejects an unsupported brand before complaining about length', () => {
      expect(
        validateCardForm(form({ number: '3782822463100005' }), NOW).number,
      ).toBe('UNSUPPORTED_BRAND');
    });

    it('reports an incomplete number', () => {
      expect(validateCardForm(form({ number: '424242' }), NOW).number).toBe(
        'INCOMPLETE',
      );
    });

    it('reports a failed checksum on a complete number', () => {
      expect(
        validateCardForm(form({ number: '4242424242424243' }), NOW).number,
      ).toBe('INVALID_NUMBER');
    });
  });

  describe('holder', () => {
    it('requires it', () => {
      expect(validateCardForm(form({ holder: '   ' }), NOW).holder).toBe(
        'REQUIRED',
      );
    });

    it('rejects a name that is too short', () => {
      expect(validateCardForm(form({ holder: 'AB' }), NOW).holder).toBe(
        'INVALID_HOLDER',
      );
    });

    it('rejects digits in the name', () => {
      expect(validateCardForm(form({ holder: 'ADA 2' }), NOW).holder).toBe(
        'INVALID_HOLDER',
      );
    });

    it.each(['JOSÉ PÉREZ', "O'BRIEN", 'ANNE-MARIE ST. CLAIR'])(
      'accepts the real-world name %p',
      holder => {
        expect(validateCardForm(form({ holder }), NOW).holder).toBeUndefined();
      },
    );
  });

  describe('expiry', () => {
    it('requires it', () => {
      expect(validateCardForm(form({ expiry: '' }), NOW).expiry).toBe(
        'REQUIRED',
      );
    });

    it('rejects a malformed value', () => {
      expect(validateCardForm(form({ expiry: '1350' }), NOW).expiry).toBe(
        'INVALID_EXPIRY',
      );
    });

    it('rejects an expired card', () => {
      expect(validateCardForm(form({ expiry: '0125' }), NOW).expiry).toBe(
        'EXPIRED',
      );
    });
  });

  describe('cvv', () => {
    it('requires it', () => {
      expect(validateCardForm(form({ cvv: '' }), NOW).cvv).toBe('REQUIRED');
    });

    it.each(['12', '1234'])('rejects the wrong length %p', cvv => {
      expect(validateCardForm(form({ cvv }), NOW).cvv).toBe('INVALID_CVV');
    });
  });

  describe('installments', () => {
    it.each([0, -1, 37, 1.5])('rejects %p', installments => {
      expect(validateCardForm(form({ installments }), NOW).installments).toBe(
        'INVALID_INSTALLMENTS',
      );
    });

    it.each([1, 12, 36])('accepts %p', installments => {
      expect(
        validateCardForm(form({ installments }), NOW).installments,
      ).toBeUndefined();
    });
  });

  it('reports every broken field at once, not just the first', () => {
    const errors = validateCardForm(
      { number: '', holder: '', expiry: '', cvv: '', installments: 0 },
      NOW,
    );
    expect(Object.keys(errors).sort()).toEqual([
      'cvv',
      'expiry',
      'holder',
      'installments',
      'number',
    ]);
  });
});

describe('masking', () => {
  it('keeps the last four digits', () => {
    expect(lastFourOf(VISA)).toBe('4242');
  });

  it('masks everything else', () => {
    expect(maskCardNumber(VISA)).toBe('•••• 4242');
  });

  it('never leaks the full number', () => {
    expect(maskCardNumber(VISA)).not.toContain('4242424242');
  });
});
