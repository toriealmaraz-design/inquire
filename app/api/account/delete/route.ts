import { createClient as createServiceClient } from '@supabase/supabase-js'
import { and, eq, isNull, sql } from 'drizzle-orm'
import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { announcements, payoutDetails, pushSubscriptions, submissions, userRoleAssignments, users } from '@/lib/db/schema'
import { createClient } from '@/lib/supabase/server'
import { getUser } from '@/lib/auth'
import { audit } from '@/lib/audit'
import { consumeRateLimit } from '@/lib/rate-limit'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const OPEN_TICKET_SQL = sql`coalesce(${submissions.status}, '') !~* 'paid|delivered|complete|cancel'`

async function blockersFor(userId: number) {
  const [[open], [money]] = await Promise.all([
    db.select({ count: sql<number>`count(*)::int` }).from(submissions)
      .where(and(eq(submissions.assignedTo, userId), OPEN_TICKET_SQL)),
    db.select({
      specialistDue: sql<number>`coalesce(sum(case when ${submissions.assignedTo} = ${userId} then ${submissions.specialistFeeGhs} else 0 end), 0)`,
      commissionDue: sql<number>`coalesce(sum(case when ${submissions.assignedTo} = ${userId} and ${submissions.commissionStatus} = 'AVAILABLE' then ${submissions.commissionGhs} else 0 end), 0)`,
      referralDue: sql<number>`coalesce(sum(case when ${submissions.referredBy} = ${userId} and ${submissions.commissionStatus} = 'AVAILABLE' then ${submissions.referralCommissionGhs} else 0 end), 0)`,
      overrideDue: sql<number>`coalesce(sum(case when ${submissions.uplineAgentId} = ${userId} and ${submissions.commissionStatus} = 'AVAILABLE' then ${submissions.overrideGhs} else 0 end), 0)`,
    }).from(submissions)
      .where(and(
        sql`(${submissions.assignedTo} = ${userId} or ${submissions.referredBy} = ${userId} or ${submissions.uplineAgentId} = ${userId})`,
        sql`${submissions.paidAt} is not null`,
        isNull(submissions.settlementDate),
      )),
  ])
  const unpaidGhs = Number(money?.specialistDue || 0) + Number(money?.commissionDue || 0)
    + Number(money?.referralDue || 0) + Number(money?.overrideDue || 0)
  return { openTickets: Number(open?.count || 0), unpaidGhs: Math.round(unpaidGhs * 100) / 100 }
}

function blockerReasons(blockers: { openTickets: number; unpaidGhs: number }) {
  const reasons: string[] = []
  if (blockers.openTickets > 0) {
    reasons.push(`You still have ${blockers.openTickets} open ticket(s) assigned to you. Finish or hand them back to an admin first — open work cannot be deleted with the account.`)
  }
  if (blockers.unpaidGhs > 0.005) {
    reasons.push(`You still have GHS ${blockers.unpaidGhs.toFixed(2)} in unpaid earnings. Ask an admin to settle them first — unpaid money cannot be deleted with the account.`)
  }
  return reasons
}

/** Preflight for the self-service deletion screen: why deletion is blocked, if it is. */
export async function GET() {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })
  const blockers = await blockersFor(user.id)
  const reasons = blockerReasons(blockers)
  return NextResponse.json({ canDelete: reasons.length === 0, blockers, reasons })
}

/**
 * Group 2 self-service account deletion. Blocks while open tickets or
 * unpaid earnings remain, ends all sessions, anonymizes the profile and
 * payout destination, unlinks ticket assignments, and keeps the financial
 * amounts and audit trail the business must retain. Available inside the
 * app at /dashboard/account (never requires an external channel).
 */
export async function POST(request: Request) {
  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'Sign in first.' }, { status: 401 })

  const limit = await consumeRateLimit(`account:delete:${user.id}`, 3, 3600)
  if (!limit.allowed) return NextResponse.json({ error: 'Too many attempts just now. Please try again shortly.' }, { status: 429 })

  const body = await request.json().catch(() => null)
  if (body?.confirm !== 'DELETE') {
    return NextResponse.json({ error: 'Type DELETE to confirm closing your account.' }, { status: 400 })
  }

  const blockers = await blockersFor(user.id)
  const reasons = blockerReasons(blockers)
  if (reasons.length) {
    return NextResponse.json({ error: reasons.join(' '), blockers, reasons }, { status: 409 })
  }

  // Capture the current access token before anonymising, for global sign-out.
  let accessToken: string | null = null
  try {
    const supabase = await createClient()
    const { data } = await supabase.auth.getSession()
    accessToken = data.session?.access_token || null
  } catch {}

  const now = new Date()
  await db.transaction(async (tx) => {
    await tx.update(submissions).set({ assignedTo: null }).where(eq(submissions.assignedTo, user.id))
    await tx.update(submissions).set({ referredBy: null }).where(eq(submissions.referredBy, user.id))
    await tx.update(submissions).set({ uplineAgentId: null }).where(eq(submissions.uplineAgentId, user.id))
    await tx.update(announcements).set({ createdBy: null }).where(eq(announcements.createdBy, user.id))
    await tx.delete(pushSubscriptions).where(eq(pushSubscriptions.userId, user.id))
    await tx.delete(payoutDetails).where(eq(payoutDetails.userId, user.id))
    await tx.delete(userRoleAssignments).where(eq(userRoleAssignments.userId, user.id))
    await tx.update(users).set({
      name: 'Deleted user',
      email: `deleted-${user.id}@deleted.invalid`,
      avatar: null,
      profile: null,
      workerProfile: null,
      referrerProfile: null,
      applicationNote: null,
      referralCode: null,
      status: 'deleted',
      anonymizedAt: now,
      updatedAt: now,
    }).where(eq(users.id, user.id))
  })

  await audit({
    actor: user,
    action: 'account.self_delete',
    entity: 'user',
    entityId: user.id,
    detail: { blockers },
    request,
  }).catch(() => null)

  // End every session, then remove the auth identity where configured.
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()
  let authRemoved = false
  if (serviceKey && supabaseUrl) {
    try {
      const admin = createServiceClient(supabaseUrl, serviceKey, {
        auth: { autoRefreshToken: false, persistSession: false },
      })
      if (accessToken) await admin.auth.admin.signOut(accessToken, 'global').catch(() => null)
      const [authRow] = await db.select({ authId: users.authId }).from(users).where(eq(users.id, user.id)).limit(1)
      const { error } = authRow?.authId
        ? await admin.auth.admin.deleteUser(authRow.authId)
        : { error: null }
      if (error) logError('Auth user deletion failed:')
      else authRemoved = true
    } catch (error) {
      logError('Auth user deletion failed:')
    }
  }

  return NextResponse.json({ ok: true, authRemoved })
}
