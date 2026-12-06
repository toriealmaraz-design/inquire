/** Shared date-range + CSV helpers for admin report endpoints. */

export function isoDate(value: string | null, fallback: Date): string {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return fallback.toISOString().slice(0, 10)
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(date.getTime()) ? fallback.toISOString().slice(0, 10) : value
}

export function reportRange(params: URLSearchParams): { from: string; to: string } {
  const to = isoDate(params.get('to'), new Date())
  const defaultFrom = new Date(Date.now() - 8 * 7 * 24 * 3_600_000)
  const from = isoDate(params.get('from'), defaultFrom)
  return from <= to ? { from, to } : { from: to, to: from }
}

export function csvCell(value: unknown): string {
  if (value === null || value === undefined) return ''
  if (value instanceof Date) return value.toISOString()
  return String(value)
}

export function csvText(headers: string[], rows: (string | number | null)[][]): string {
  const line = (values: (string | number | null)[]) =>
    values.map((value) => `"${csvCell(value).replace(/"/g, '""')}"`).join(',')
  return `\ufeff${line(headers)}\r\n${rows.map(line).join('\r\n')}\r\n`
}

export function csvDownload(filename: string, body: string): Response {
  return new Response(body, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${filename}"`,
      'Cache-Control': 'no-store',
    },
  })
}
