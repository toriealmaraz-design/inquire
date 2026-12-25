/**
 * Spreadsheet formula-injection guard (Group 2).
 * Text cells that start with =, +, - or @ (optionally after spaces/tabs)
 * are treated as formulas by Excel/Sheets even inside quoted CSV fields,
 * so prefix them with a single quote to force text interpretation.
 * Numbers are never touched (a negative amount stays a number).
 */
export function neutraliseCsvCell(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return value.toISOString()
  if (typeof value === 'object') return JSON.stringify(value)
  const text = String(value)
  if (typeof value === 'string' && /^[\t ]*[=+\-@]/.test(text)) return `'${text}`
  return text
}
