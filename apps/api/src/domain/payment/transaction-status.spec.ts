import {
  isKnownStatus,
  isTerminalStatus,
  TransactionStatus,
} from './transaction-status';

describe('transaction status', () => {
  describe('isTerminalStatus', () => {
    it.each([
      TransactionStatus.APPROVED,
      TransactionStatus.DECLINED,
      TransactionStatus.VOIDED,
      TransactionStatus.ERROR,
    ] as const)('%s is terminal', (status) => {
      expect(isTerminalStatus(status)).toBe(true);
    });

    it('PENDING is not terminal', () => {
      expect(isTerminalStatus(TransactionStatus.PENDING)).toBe(false);
    });
  });

  describe('isKnownStatus', () => {
    it.each(Object.values(TransactionStatus))('recognises %s', (status) => {
      expect(isKnownStatus(status)).toBe(true);
    });

    // The gateway could introduce a status we have never seen; treating an
    // unknown string as valid would let it flow into the aggregate unchecked.
    it.each(['SETTLED', 'pending', '', 'toString', 'constructor'])(
      'rejects %p',
      (value) => {
        expect(isKnownStatus(value)).toBe(false);
      },
    );
  });
});
