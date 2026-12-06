import { NextResponse } from 'next/server'
import { asc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { payoutDetails, users } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Pending participation applications (either mode awaiting a decision). */
export async function GET() {
  const allowed = await guard('manage_users')
  if (!allowed.ok) return allowed.response

  const rows = await db.select({
    id: users.id,
    name: users.name,
    email: users.email,
    role: users.role,
    status: users.status,
    field: users.field,
    createdAt: users.createdAt,
    referrerStatus: users.referrerStatus,
    workerStatus: users.workerStatus,
    workerProfile: users.workerProfile,
    referrerProfile: users.referrerProfile,
    profile: users.profile,
    applicationNote: users.applicationNote,
    commissionRatePercent: users.commissionRatePercent,
    specialistRatePercent: users.specialistRatePercent,
  }).from(users).orderBy(asc(users.createdAt))

  const pending = rows.filter((r) => r.referrerStatus === 'pending' || r.workerStatus === 'pending')
  if (!pending.length) return NextResponse.json({ rows: [] })

  const payouts = await db.select({ userId: payoutDetails.userId, method: payoutDetails.method, number: payoutDetails.number })
    .from(payoutDetails)
  const payoutByUser = new Map(payouts.map((p) => [p.userId, p]))

  return NextResponse.json({
    rows: pending.map((r) => {
      const payout = payoutByUser.get(r.id)
      return {
        ...r,
        payoutMethod: payout?.method ?? null,
        payoutLast3: payout ? payout.number.replace(/\D/g, '').slice(-3) : null,
      }
    }),
  })
}
