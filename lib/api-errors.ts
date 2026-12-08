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

function causeDetail(cause: unknown): string {
  if (!cause) return ''
  const record = (typeof cause === 'object' ? cause : {}) as { code?: unknown; message?: unknown; cause?: { code?: unknown; message?: unknown } }
  const inner = record.cause || {}
  const code = typeof inner.code === 'string' ? inner.code : typeof record.code === 'string' ? record.code : ''
  const message = typeof inner.message === 'string' ? inner.message : record instanceof Error ? record.message : String(cause)
  return `${code ? `[${code}] ` : ''}${message}`.slice(0, 600)
}

export function apiError(status: number, message: string, options?: { cause?: unknown; label?: string; request?: Request }): NextResponse {
  const reference = newRequestReference()
  const label = options?.label || 'api'
  console.error(`[${label}] ref=${reference} status=${status} ${causeDetail(options?.cause)}`.trim())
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
