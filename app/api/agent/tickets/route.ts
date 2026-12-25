import { NextResponse } from 'next/server'
import { deadlineLabels } from '@/lib/deadline-label'
import { desc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { submissions, ticketRatings } from '@/lib/db/schema'
import { getStaffUser } from '@/lib/auth'
import { roundGhs } from '@/lib/commission'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Worker's own assigned tickets + fee earnings summary + average rating. */
export async function GET() {
  const user = await getStaffUser()
  if (!user) return NextResponse.json({ error: 'Staff sign-in required.' }, { status: 403 })

  try {
    const [rows, ratingRows] = await Promise.all([
      db.select({
        id: submissions.id,
        ticketId: submissions.ticketId,
        serviceType: submissions.serviceType,
        category: submissions.category,
        title: submissions.title,
        status: submissions.status,
        urgency: submissions.urgency,
        dueAt: submissions.dueAt,
        priceGhs: submissions.priceGhs,
        specialistFeeGhs: submissions.specialistFeeGhs,
        paidAt: submissions.paidAt,
        payoutReference: submissions.payoutReference,
        settlementDate: submissions.settlementDate,
      }).from(submissions).where(eq(submissions.assignedTo, user.id)).orderBy(desc(submissions.createdAt)).limit(100),
      db.select({ rating: ticketRatings.rating }).from(ticketRatings)
        .innerJoin(submissions, eq(ticketRatings.submissionId, submissions.id))
        .where(eq(submissions.assignedTo, user.id)),
    ])

    const feesEarned = roundGhs(rows.filter((r) => r.paidAt).reduce((s, r) => s + Number(r.specialistFeeGhs || 0), 0))
    const feesPaid = roundGhs(rows.filter((r) => r.settlementDate).reduce((s, r) => s + Number(r.specialistFeeGhs || 0), 0))
    const avgRating = ratingRows.length
      ? Math.round((ratingRows.reduce((s, r) => s + r.rating, 0) / ratingRows.length) * 100) / 100
      : null

    return NextResponse.json({
      tickets: rows.map((r) => ({
        ...r,
        ...deadlineLabels(r.dueAt),
        dueAt: r.dueAt ? r.dueAt.toISOString() : null,
        paidAt: r.paidAt ? r.paidAt.toISOString() : null,
        settlementDate: r.settlementDate ? r.settlementDate.toISOString() : null,
      })),
      feesEarnedGhs: feesEarned,
      feesPaidGhs: feesPaid,
      feesAwaitingGhs: roundGhs(Math.max(0, feesEarned - feesPaid)),
      avgRating,
      ratingsCount: ratingRows.length,
    })
  } catch (error) {
    logError('Worker tickets failed:')
    return NextResponse.json({ error: 'Could not load your tickets.' }, { status: 500 })
  }
}
