import { randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'

/**
 * Server-side error responses (Group 4): every failure leaves with a short
 * plain message plus a short reference id; the technical detail (message,
 * code) is logged server-side tagged with the same id so a user quoting
 * "Reference: abc123" can be matched to the log line exactly.
 */

export function newRequestReference(): string {
  return randomBytes(4).toString('hex')
}

/** Coarse error code only — never the message, SQL or stack. */
function causeCode(cause: unknown): string {
  if (!cause) return ''
  const record = (typeof cause === 'object' ? cause : {}) as { code?: unknown; status?: unknown; cause?: { code?: unknown } }
  const raw = record.cause?.code ?? record.code ?? record.status
  if (typeof raw === 'string' && /^[A-Z0-9_]{2,40}$/.test(raw)) return ` code=${raw}`
  if (typeof raw === 'number' && Number.isInteger(raw)) return ` code=${raw}`
  return ''
}

export function apiError(status: number, message: string, options?: { cause?: unknown; label?: string; request?: Request }): NextResponse {
  const reference = newRequestReference()
  const label = options?.label || 'api'
  console.error(`[${label}] ref=${reference} status=${status}${causeCode(options?.cause)}`)
  return NextResponse.json(
    { error: message, reference },
    { status, headers: { 'x-request-id': reference } },
  )
}

export function serverError(label: string, cause?: unknown, message = 'Something went wrong on our side. Please try again in a moment.'): NextResponse {
  return apiError(500, message, { label, cause })
}

/** Friendly busy response used when a public limit is hit. */
export const BUSY_MESSAGE = 'We’re very busy right now. Please wait a minute and try again.'

export function busyError(label: string): NextResponse {
  return apiError(429, BUSY_MESSAGE, { label })
}
