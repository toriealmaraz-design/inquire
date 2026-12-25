import { NextResponse } from 'next/server'
import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { capabilities, roleCapabilities, roles } from '@/lib/db/schema'
import { audit } from '@/lib/audit'
import { recordPolicyVersion, requireAal2, requireRoleEditor, validateGrant } from '@/lib/roles-admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const SCOPES = ['own', 'assigned', 'lane', 'team', 'all', 'deny']

/**
 * Set (or remove, scope=null) one role→capability grant.
 * Invariants: critical caps are Owner-role-only and the Owner role must
 * always retain every critical capability; community roles can never hold
 * contact-reveal/money/export capabilities. Critical grants require AAL2.
 */
export async function PUT(request: Request) {
  const allowed = await requireRoleEditor()
  if (!allowed.ok) return allowed.response
  const body = await request.json().catch(() => null)
  const roleKey = typeof body?.roleKey === 'string' ? body.roleKey : ''
  const capability = typeof body?.capability === 'string' ? body.capability : ''
  const scope = body?.scope === null ? null : (typeof body?.scope === 'string' ? body.scope : undefined)
  if (scope !== null && (scope === undefined || !SCOPES.includes(scope))) {
    return NextResponse.json({ error: 'Choose a valid scope (own, assigned, lane, team, all, deny) or null to remove.' }, { status: 400 })
  }

  const [role] = await db.select().from(roles).where(eq(roles.key, roleKey)).limit(1)
  if (!role) return NextResponse.json({ error: 'Role not found.' }, { status: 404 })
  const [cap] = await db.select().from(capabilities).where(eq(capabilities.key, capability)).limit(1)
  if (!cap) return NextResponse.json({ error: 'Capability not found.' }, { status: 404 })

  if (scope !== null) {
    const invalid = validateGrant({ roleKey, roleTrack: role.track, capability, capabilityRisk: cap.risk, scope })
    if (invalid) return NextResponse.json({ error: invalid }, { status: 400 })
  }
  if (roleKey === 'owner' && cap.risk === 'critical' && scope === null) {
    return NextResponse.json({ error: 'The Owner role must always retain every critical capability.' }, { status: 400 })
  }
  if (cap.risk === 'critical' || capability === 'owner.contact') {
    const aal = await requireAal2({ factorRequired: true })
    if (!aal.ok) return aal.response
  }

  let constraints: Record<string, unknown> = {}
  if (body?.constraints !== undefined) {
    if (!body.constraints || typeof body.constraints !== 'object' || Array.isArray(body.constraints)) {
      return NextResponse.json({ error: 'Constraints must be a JSON object.' }, { status: 400 })
    }
    constraints = body.constraints as Record<string, unknown>
  } else if (scope !== null) {
    const [existing] = await db.select().from(roleCapabilities)
      .where(and(eq(roleCapabilities.roleKey, roleKey), eq(roleCapabilities.capabilityKey, capability))).limit(1)
    constraints = (existing?.constraints as Record<string, unknown>) || {}
  }

  if (scope === null) {
    await db.delete(roleCapabilities).where(and(eq(roleCapabilities.roleKey, roleKey), eq(roleCapabilities.capabilityKey, capability)))
  } else {
    await db.insert(roleCapabilities).values({ roleKey, capabilityKey: capability, scope, constraints })
      .onConflictDoUpdate({
        target: [roleCapabilities.roleKey, roleCapabilities.capabilityKey],
        set: { scope, constraints },
      })
  }
  await recordPolicyVersion(`${scope === null ? 'Removed' : `Set ${scope}`} grant ${capability} ${scope === null ? 'from' : 'on'} role ${roleKey}`, allowed.user.id)
  await audit({ actor: allowed.user, action: 'role.grant_update', entity: 'role', entityId: roleKey, detail: { capability, scope, constraints }, request })
  return NextResponse.json({ ok: true })
}
