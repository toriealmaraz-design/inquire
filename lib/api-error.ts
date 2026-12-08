/**
 * Client-side error mapping (Group 4): turn API failures into one short,
 * plain sentence, hiding raw database/provider text, stack traces and
 * codes. When the server supplies a short reference id it is appended as
 * "Reference: abc123" so support can match the server log line.
 */

const RAW_TEXT_PATTERNS = [
  /sqlstate|postgres|relation .* does not exist|column .* does not exist|duplicate key|violates/i,
  /password authentication|connection refused|ECONNREFUSED|ETIMEDOUT|fetch failed/i,
  /\bat\s+.+\s*\(.+:\d+:\d+\)/, // stack frames
  /undefined|null is not an object|cannot read propert/i,
  /stack:/i,
]

export type FriendlyApiError = { message: string; reference?: string }

export function friendlyApiError(data: unknown, fallback: string): FriendlyApiError {
  const record = (data && typeof data === 'object' ? data : {}) as { error?: unknown; message?: unknown; reference?: unknown }
  const raw = typeof record.error === 'string' ? record.error : typeof record.message === 'string' ? record.message : ''
  const reference = typeof record.reference === 'string' && /^[a-zA-Z0-9-]{6,16}$/.test(record.reference)
    ? record.reference
    : undefined
  const looksRaw = !raw || raw.length > 180 || RAW_TEXT_PATTERNS.some((re) => re.test(raw))
  return { message: looksRaw ? fallback : raw, reference }
}

export function friendlyErrorText(data: unknown, fallback: string): string {
  const { message, reference } = friendlyApiError(data, fallback)
  return reference ? `${message} Reference: ${reference}` : message
}

/** For caught Error objects whose message may be a server JSON string. */
export function friendlyCaughtText(error: unknown, fallback: string): string {
  if (error instanceof Error) return friendlyErrorText({ error: error.message }, fallback)
  return fallback
}
