import { NextResponse } from 'next/server'
import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { promotionCases, roles, userRoleAssignments } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { hasGranular, loadEffectivePermissions } from '@/lib/authz-db'
import { actorTopRank } from '@/lib/roles-admin'
import { approveCase, confirmCase, demoteCase, revertCase } from '@/lib/promotions'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const ACTIONS = ['approve', 'reject', 'confirm', 'revert', 'demote'] as const
type Action = (typeof ACTIONS)[number]

/**
 * Promotion decisions. Rank protection (decider must outrank the target
 * role), no self-approval, and — with the engine on — the granular
 * applications.review capability. Approving starts earned probation;
 * confirm/revert/demote settle the earned assignment.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const allowed = await guard('manage_users')
  if (!allowed.ok) return allowed.response
  const perms = await loadEffectivePermissions(allowed.user.id, allowed.user.role).catch(() => null)
  if (perms && !hasGranular(perms, 'applications.review')) {
    return NextResponse.json({ error: 'Your role does not allow this action.' }, { status: 403 })
  }
  const { user } = allowed
  const id = Number((await context.params).id)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid case.' }, { status: 400 })

  const body = await request.json().catch(() => null)
  const action = ACTIONS.includes(body?.action) ? (body.action as Action) : null
  if (!action) return NextResponse.json({ error: 'Choose an action.' }, { status: 400 })
  const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 500) : ''

  const [caseRow] = await db.select().from(promotionCases).where(eq(promotionCases.id, id)).limit(1)
  if (!caseRow) return NextResponse.json({ error: 'Case not found.' }, { status: 404 })

  if ((action === 'approve' || action === 'confirm' || action === 'demote') && caseRow.userId === user.id) {
    return NextResponse.json({ error: 'You cannot approve your own promotion.' }, { status: 400 })
  }
  const [targetRole] = await db.select({ rank: roles.rank }).from(roles).where(eq(roles.key, caseRow.targetRole)).limit(1)
  const actorRank = await actorTopRank(user.id, user.role)
  if (targetRole && actorRank <= targetRole.rank) {
    return NextResponse.json({ error: 'Rank protection: only someone senior to the target role can decide this case.' }, { status: 403 })
  }

  const now = new Date()
  if (action === 'approve') {
    if (!['nominated', 'eligible'].includes(caseRow.status)) return NextResponse.json({ error: 'Only nominated or eligible cases can be approved.' }, { status: 409 })
    const result = await approveCase(caseRow, user)
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 })
  } else if (action === 'reject') {
    if (!['nominated', 'eligible'].includes(caseRow.status)) return NextResponse.json({ error: 'Only nominated or eligible cases can be rejected.' }, { status: 409 })
    await db.update(promotionCases).set({ status: 'rejected', reason: reason || caseRow.reason, decidedBy: user.id, decidedAt: now, updatedAt: now }).where(eq(promotionCases.id, id))
    await audit({ actor: user, action: 'promotion.reject', entity: 'promotion_case', entityId: id, detail: { userId: caseRow.userId, reason: reason || undefined }, request })
  } else if (action === 'confirm') {
    if (caseRow.status !== 'probation') return NextResponse.json({ error: 'Only a case on probation can be confirmed.' }, { status: 409 })
    await confirmCase(caseRow, user)
  } else if (action === 'revert') {
    if (caseRow.status !== 'probation') return NextResponse.json({ error: 'Only a case on probation can be reverted.' }, { status: 409 })
    await revertCase(caseRow, user)
  } else if (action === 'demote') {
    if (!['demotion_review', 'confirmed'].includes(caseRow.status)) return NextResponse.json({ error: 'Only a demotion-review or confirmed case can be demoted.' }, { status: 409 })
    let target = caseRow
    if (!caseRow.assignmentId) {
      const [assignment] = await db.select({ id: userRoleAssignments.id }).from(userRoleAssignments)
        .where(and(
          eq(userRoleAssignments.userId, caseRow.userId),
          eq(userRoleAssignments.roleKey, caseRow.targetRole),
          eq(userRoleAssignments.source, 'earned'),
          eq(userRoleAssignments.status, 'active'),
        )).limit(1)
      if (assignment) target = { ...caseRow, assignmentId: assignment.id }
    }
    await demoteCase(target, user)
  }

  const [updated] = await db.select().from(promotionCases).where(eq(promotionCases.id, id)).limit(1)
  return NextResponse.json({ ok: true, case: updated })
}
