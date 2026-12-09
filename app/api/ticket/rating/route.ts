import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { submissions, ticketRatings } from '@/lib/db/schema'
import { clientIp } from '@/lib/audit'
import { consumeRateLimit } from '@/lib/rate-limit'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Public post-delivery rating (1–5 + optional comment), one per ticket. */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const ticketId = typeof body?.ticketId === 'string' ? body.ticketId.trim().slice(0, 20) : ''
  const rating = Number(body?.rating)
  const comment = typeof body?.comment === 'string' ? body.comment.trim().slice(0, 500) : ''
  if (!ticketId) return NextResponse.json({ error: 'Ticket number is required.' }, { status: 400 })
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    return NextResponse.json({ error: 'Choose a rating from 1 to 5 stars.' }, { status: 400 })
  }

  try {
    const [ticket] = await db
      .select({ id: submissions.id, status: submissions.status, clientSignoffAt: submissions.clientSignoffAt })
      .from(submissions)
      .where(eq(submissions.ticketId, ticketId))
      .limit(1)
    if (!ticket) return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 })

    const delivered = /delivered|complete|paid/i.test(ticket.status || '') || !!ticket.clientSignoffAt
    if (!delivered) {
      return NextResponse.json({ error: 'Ratings open once your ticket has been delivered.' }, { status: 409 })
    }

    const limit = await consumeRateLimit(`rating:${clientIp(request) || 'unknown'}:${ticketId}`, 5, 3600)
    if (!limit.allowed) {
      return NextResponse.json({ error: 'You have rated this ticket several times recently. Please try again later.' }, { status: 429 })
    }

    await db
      .insert(ticketRatings)
      .values({ submissionId: ticket.id, rating, comment: comment || null })
      .onConflictDoUpdate({
        target: ticketRatings.submissionId,
        set: { rating, comment: comment || null, createdAt: new Date() },
      })
    return NextResponse.json({ ok: true })
  } catch (error) {
    logError('Ticket rating failed:')
    return NextResponse.json({ error: 'Could not save your rating. Please try again.' }, { status: 500 })
  }
}
