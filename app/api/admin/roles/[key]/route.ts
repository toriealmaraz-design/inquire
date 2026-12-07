import { NextResponse } from 'next/server'
import { and, eq, inArray } from 'drizzle-orm'
import { db } from '@/lib/db'
import { roles, userRoleAssignments } from '@/lib/db/schema'
import { audit } from '@/lib/audit'
import { recordPolicyVersion, requireAal2, requireRoleEditor } from '@/lib/roles-admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Edit role metadata. The Owner role can never be deactivated; a role in use cannot be deactivated. */
export async function PATCH(request: Request, context: { params: Promise<{ key: string }> }) {
  const allowed = await requireRoleEditor()
  if (!allowed.ok) return allowed.response
  const key = (await context.params).key
  const [role] = await db.select().from(roles).where(eq(roles.key, key)).limit(1)
  if (!role) return NextResponse.json({ error: 'Role not found.' }, { status: 404 })

  const body = await request.json().catch(() => null)
  const updates: Partial<typeof roles.$inferInsert> = { updatedAt: new Date() }
  if (typeof body?.label === 'string' && body.label.trim()) updates.label = body.label.trim().slice(0, 120)
  if (typeof body?.description === 'string') updates.description = body.description.trim().slice(0, 500) || null
  if (typeof body?.defaultLanding === 'string' && body.defaultLanding.trim()) updates.defaultLanding = body.defaultLanding.trim().slice(0, 60)
  if (Array.isArray(body?.homeCards)) updates.homeCards = body.homeCards.filter((c: unknown) => typeof c === 'string').slice(0, 10)
  if (typeof body?.activeFlag === 'boolean') {
    if (body.activeFlag === false && key === 'owner') {
      return NextResponse.json({ error: 'The Owner role cannot be deactivated (last-Owner protection).' }, { status: 400 })
    }
    if (body.activeFlag === false && role.activeFlag) {
      const inUse = await db.select({ id: userRoleAssignments.id }).from(userRoleAssignments)
        .where(and(eq(userRoleAssignments.roleKey, key), inArray(userRoleAssignments.status, ['active', 'probation']))).limit(1)
      if (inUse.length) return NextResponse.json({ error: 'This role is still assigned to users. Remove those assignments first.' }, { status: 400 })
      const aal = await requireAal2({ factorRequired: true })
      if (!aal.ok) return aal.response
    }
    updates.activeFlag = body.activeFlag
  }
  if (Object.keys(updates).length === 1) return NextResponse.json({ error: 'Nothing to save.' }, { status: 400 })

  const [updated] = await db.update(roles).set(updates).where(eq(roles.key, key)).returning()
  await recordPolicyVersion(`Edited role ${key}`, allowed.user.id)
  await audit({ actor: allowed.user, action: 'role.update', entity: 'role', entityId: key, detail: { updates: Object.keys(updates).filter((k) => k !== 'updatedAt') }, request })
  return NextResponse.json({ role: updated })
}
