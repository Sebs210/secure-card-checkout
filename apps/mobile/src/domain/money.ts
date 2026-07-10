/**
 * Amounts travel as integer cents, exactly as the backend and the payment
 * provider handle them. They are turned into text only at the moment of render.
 */
export const centsToUnits = (amountInCents: number): number =>
  amountInCents / 100;

/**
 * Formats Colombian pesos the way Colombians write them: `$ 42.990`, with a dot
 * as the thousands separator and no decimals, since the centavo is not in use.
 *
 * Intl is not used: Hermes ships without full ICU on Android, so `Intl` either
 * throws or silently formats as en-US depending on the build.
 */
export function formatCop(amountInCents: number): string {
  const units = Math.round(centsToUnits(amountInCents));
  const grouped = String(Math.abs(units)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${units < 0 ? '-' : ''}$ ${grouped}`;
}
