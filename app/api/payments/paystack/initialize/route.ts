import { NextResponse } from 'next/server'
import { consumeRateLimit } from '@/lib/rate-limit'
import { actorKeyFor, runIdempotent } from '@/lib/idempotency'
import { initializeForTicket } from '@/lib/paystack'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Start a Paystack payment for a ticket. The amount comes only from the
 * stored quote on the server (deposit % in Settings); the browser only
 * supplies the ticket number + brief contact for verification.
 */
async function handleInitialize(request: Request) {
  try {
    const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown'
    const body = await request.json().catch(() => null)
    const ticketId = typeof body?.ticketId === 'string' ? body.ticketId.trim().toUpperCase() : ''
    if (!ticketId) return NextResponse.json({ error: 'Ticket numbers look like AC-2610-001.' }, { status: 400 })
    const rate = await consumeRateLimit(`paystack-init:${ticketId}:${ip}`, 10, 3600)
    if (!rate.allowed) return NextResponse.json({ error: 'Too many payment attempts. Please wait a little and try again.' }, { status: 429 })

    const result = await initializeForTicket({
      ticketRef: ticketId,
      contact: typeof body?.contact === 'string' ? body.contact : '',
      origin: new URL(request.url).origin,
    })
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
    return NextResponse.json({
      authorizationUrl: result.authorizationUrl,
      reference: result.reference,
      amountGhs: result.amountGhs,
      expiresAt: result.expiresAt,
    })
  } catch (error) {
    logError('Paystack initialize route failed:')
    return NextResponse.json({ error: 'Could not start the payment. Please try again.' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  const payload = await request.clone().json().catch(() => null)
  const actorKey = await actorKeyFor(request)
  return runIdempotent(request, {
    scope: 'payments.initialize',
    actorKey,
    payload,
    execute: () => handleInitialize(request),
  })
}
