import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { paystackPayments, submissions } from '@/lib/db/schema'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Read-only payment status for the /track return page. Display only — this
 * endpoint never writes; only the verified webhook (or admin verify) records
 * payments. The reference itself is the capability (unguessable).
 */
export async function GET(request: Request) {
  try {
    const reference = new URL(request.url).searchParams.get('reference') || ''
    if (!reference) return NextResponse.json({ error: 'Missing reference.' }, { status: 400 })
    const [row] = await db.select({
      status: paystackPayments.status, amountGhs: paystackPayments.amountGhs, currency: paystackPayments.currency,
      ticketRef: submissions.ticketId, paidAt: paystackPayments.paidAt,
    }).from(paystackPayments)
      .innerJoin(submissions, eq(submissions.id, paystackPayments.submissionId))
      .where(eq(paystackPayments.reference, reference)).limit(1)
    if (!row) return NextResponse.json({ error: 'Payment not found.' }, { status: 404 })
    return NextResponse.json({
      status: row.status,
      amountGhs: Number(row.amountGhs),
      currency: row.currency,
      ticketRef: row.ticketRef,
      paidAt: row.paidAt,
    })
  } catch (error) {
    logError('Paystack status lookup failed:')
    return NextResponse.json({ error: 'Could not check that payment.' }, { status: 500 })
  }
}
