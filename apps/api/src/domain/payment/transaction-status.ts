/**
 * Mirrors the status vocabulary of the payment gateway so no translation table
 * is needed when reconciling a remote transaction against a local one.
 */
export const TransactionStatus = {
  PENDING: 'PENDING',
  APPROVED: 'APPROVED',
  DECLINED: 'DECLINED',
  VOIDED: 'VOIDED',
  ERROR: 'ERROR',
} as const;

export type TransactionStatus =
  (typeof TransactionStatus)[keyof typeof TransactionStatus];

export type TerminalTransactionStatus = Exclude<TransactionStatus, 'PENDING'>;

const TERMINAL_STATUSES: ReadonlySet<TransactionStatus> = new Set([
  TransactionStatus.APPROVED,
  TransactionStatus.DECLINED,
  TransactionStatus.VOIDED,
  TransactionStatus.ERROR,
]);

export function isTerminalStatus(
  status: TransactionStatus,
): status is TerminalTransactionStatus {
  return TERMINAL_STATUSES.has(status);
}

export function isKnownStatus(value: string): value is TransactionStatus {
  return Object.prototype.hasOwnProperty.call(TransactionStatus, value);
}
