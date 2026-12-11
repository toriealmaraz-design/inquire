/** Money formatting and rounding for GHS (Ghana Cedis).
 * Single source of truth: all modules (paystack, commissions, quotes, receipts,
 * reports, exports) import from here so results are identical.
 */

/** Round a GHS value to 2 decimal places, half-up. */
export function roundGhs(n: number): number {
  return Math.round(Number(n) * 100) / 100
}

/** Format a GHS number as a string with "GHS " prefix and 2 decimal places. */
export function formatGhs(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return 'GHS 0.00'
  const n = Number(value)
  if (Number.isNaN(n)) return 'GHS 0.00'
  return `GHS ${roundGhs(n).toFixed(2)}`
}

/** Format a GHS amount for display in quotes/receipts/reports. */
export function formatGhsShort(value: number | string | null | undefined): string {
  if (value === null || value === undefined) return '0.00'
  const n = Number(value)
  if (Number.isNaN(n)) return '0.00'
  return roundGhs(n).toFixed(2)
}
