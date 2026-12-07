import { NextResponse } from 'next/server'
import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { roles, userRoleAssignments, users } from '@/lib/db/schema'
import { audit } from '@/lib/audit'
import { actorTopRank, canAssignRole, requireAal2, requireRoleEditor } from '@/lib/roles-admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Appointed assignments only (earned assignments come from the promotion
 * engine). Rank protection: only roles below the actor's rank — owners may
 * also grant Owner (AAL2 + factor). The last active Owner can never be
 * demoted here, and nobody can remove their own assignment.
 */
export async function POST(request: Request) {
  const allowed = await requireRoleEditor()
  if (!allowed.ok) return allowed.response
  const body = await request.json().catch(() => null)
  const userId = Number(body?.userId)
  const roleKey = typeof body?.roleKey === 'string' ? body.roleKey : ''
  const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 500) : ''
  if (!Number.isInteger(userId) || userId < 1 || !roleKey) return NextResponse.json({ error: 'Choose a user and a role.' }, { status: 400 })

  const [role] = await db.select().from(roles).where(eq(roles.key, roleKey)).limit(1)
  if (!role) return NextResponse.json({ error: 'Role not found.' }, { status: 404 })
  if (!role.activeFlag) return NextResponse.json({ error: 'That role is inactive. Activate it first.' }, { status: 400 })
  const [target] = await db.select({ id: users.id, name: users.name }).from(users).where(eq(users.id, userId)).limit(1)
  if (!target) return NextResponse.json({ error: 'User not found.' }, { status: 404 })

  const actorRank = await actorTopRank(allowed.user.id, allowed.user.role)
  if (!canAssignRole(actorRank, role.rank)) {
    return NextResponse.json({ error: 'Rank protection: you can only assign roles below your own rank.' }, { status: 403 })
  }
  if (roleKey === 'owner') {
    const aal = await requireAal2({ factorRequired: true })
    if (!aal.ok) return aal.response
  }

  const [row] = await db.insert(userRoleAssignments).values({
    userId, roleKey, source: 'appointed', status: 'active',
    grantedBy: allowed.user.id, reason: reason || null,
  }).returning({ id: userRoleAssignments.id })
  await audit({ actor: allowed.user, action: 'role.assign', entity: 'user', entityId: userId, detail: { roleKey, assignmentId: row.id, reason: reason || undefined }, request })
  return NextResponse.json({ ok: true, assignmentId: row.id }, { status: 201 })
}

export async function DELETE(request: Request) {
  const allowed = await requireRoleEditor()
  if (!allowed.ok) return allowed.response
  const body = await request.json().catch(() => null)
  const assignmentId = Number(body?.assignmentId)
  if (!Number.isInteger(assignmentId) || assignmentId < 1) return NextResponse.json({ error: 'Choose an assignment to remove.' }, { status: 400 })

  const [assignment] = await db.select().from(userRoleAssignments).where(eq(userRoleAssignments.id, assignmentId)).limit(1)
  if (!assignment) return NextResponse.json({ error: 'Assignment not found.' }, { status: 404 })
  if (assignment.userId === allowed.user.id) {
    return NextResponse.json({ error: 'You cannot remove your own assignment here. Ask another owner.' }, { status: 400 })
  }
  if (assignment.roleKey === 'owner' && assignment.status === 'active') {
    const owners = await db.select({ id: users.id }).from(users).where(and(eq(users.role, 'super_admin'), eq(users.status, 'active')))
    if (owners.length <= 1) return NextResponse.json({ error: 'Cannot remove the last active Owner.' }, { status: 400 })
  }
  const targetUser = (await db.select({ role: users.role }).from(users).where(eq(users.id, assignment.userId)).limit(1))[0]
  const actorRank = await actorTopRank(allowed.user.id, allowed.user.role)
  const targetRank = await actorTopRank(assignment.userId, targetUser?.role)
  if (!(actorRank > targetRank || actorRank >= 100)) {
    return NextResponse.json({ error: 'Rank protection: you cannot remove assignments from someone at or above your rank.' }, { status: 403 })
  }

  await db.update(userRoleAssignments).set({ status: 'ended' }).where(eq(userRoleAssignments.id, assignmentId))
  await audit({ actor: allowed.user, action: 'role.unassign', entity: 'user', entityId: assignment.userId, detail: { roleKey: assignment.roleKey, assignmentId }, request })
  return NextResponse.json({ ok: true })
}
