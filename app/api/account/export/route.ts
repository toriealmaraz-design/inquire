import { asc, eq, or } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { payoutDetails, submissions, userRoleAssignments, users } from '@/lib/db/schema'
import { getUser } from '@/lib/auth'
import { consumeRateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Group 2: the signed-in user's own data download, offered before account
 * deletion. Contains their profile, payout destination, role history and
 * earnings/ticket summaries — never client contact details or brief text.
 */
export async function GET(request: Request) {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })

  const limit = await consumeRateLimit(`account:export:${user.id}`, 5, 3600)
  if (!limit.allowed) return NextResponse.json({ error: 'Too many downloads just now. Please try again shortly.' }, { status: 429 })

  const [profile] = await db.select({
    id: users.id, email: users.email, name: users.name, role: users.role, status: users.status,
    field: users.field, referralCode: users.referralCode, commissionRatePercent: users.commissionRatePercent,
    specialistRatePercent: users.specialistRatePercent, profile: users.profile,
    workerProfile: users.workerProfile, referrerProfile: users.referrerProfile,
    createdAt: users.createdAt, updatedAt: users.updatedAt,
  }).from(users).where(eq(users.id, user.id)).limit(1)

  const [payout] = await db.select({ method: payoutDetails.method, number: payoutDetails.number, updatedAt: payoutDetails.updatedAt })
    .from(payoutDetails).where(eq(payoutDetails.userId, user.id)).limit(1)

  const roles = await db.select({
    roleKey: userRoleAssignments.roleKey, source: userRoleAssignments.source,
    status: userRoleAssignments.status, createdAt: userRoleAssignments.createdAt,
  }).from(userRoleAssignments).where(eq(userRoleAssignments.userId, user.id)).orderBy(asc(userRoleAssignments.createdAt))

  const tickets = await db.select({
    ticketId: submissions.ticketId, status: submissions.status,
    priceGhs: submissions.priceGhs, commissionGhs: submissions.commissionGhs,
    referralCommissionGhs: submissions.referralCommissionGhs, overrideGhs: submissions.overrideGhs,
    specialistFeeGhs: submissions.specialistFeeGhs, payoutReference: submissions.payoutReference,
    settlementDate: submissions.settlementDate, paidAt: submissions.paidAt, createdAt: submissions.createdAt,
  }).from(submissions)
    .where(or(
      eq(submissions.assignedTo, user.id),
      eq(submissions.referredBy, user.id),
      eq(submissions.uplineAgentId, user.id),
    ))
    .orderBy(asc(submissions.createdAt))
    .limit(1000)

  const payload = {
    exportedAt: new Date().toISOString(),
    profile,
    payoutDestination: payout || null,
    roles,
    tickets,
  }
  return new Response(JSON.stringify(payload, null, 2), {
    headers: {
      'Content-Type': 'application/json',
      'Content-Disposition': 'attachment; filename="gemini-nexus-my-data.json"',
      'Cache-Control': 'no-store',
    },
  })
}
