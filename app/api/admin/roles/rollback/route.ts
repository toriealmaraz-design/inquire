import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { capabilities, policyVersions, roleCapabilities, roles } from '@/lib/db/schema'
import { audit } from '@/lib/audit'
import { recordPolicyVersion, requireAal2, requireRoleEditor, type CatalogSnapshot } from '@/lib/roles-admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Restore roles + capabilities + grants from a recorded policy version.
 * Capabilities/roles are upserted, grants are replaced wholesale, and the
 * rollback itself is captured as a new policy version. Assignments and
 * temporary grants are untouched. AAL2 with factor required.
 */
export async function POST(request: Request) {
  const allowed = await requireRoleEditor()
  if (!allowed.ok) return allowed.response
  const aal = await requireAal2({ factorRequired: true })
  if (!aal.ok) return aal.response
  const body = await request.json().catch(() => null)
  const versionId = Number(body?.versionId)
  if (!Number.isInteger(versionId) || versionId < 1) return NextResponse.json({ error: 'Choose a policy version.' }, { status: 400 })

  const [version] = await db.select().from(policyVersions).where(eq(policyVersions.id, versionId)).limit(1)
  if (!version) return NextResponse.json({ error: 'Policy version not found.' }, { status: 404 })
  const snapshot = version.snapshot as CatalogSnapshot
  if (!Array.isArray(snapshot?.roles) || !Array.isArray(snapshot?.capabilities) || !Array.isArray(snapshot?.grants)) {
    return NextResponse.json({ error: 'That version snapshot is incomplete and cannot be restored.' }, { status: 400 })
  }

  const capKeys = new Set(snapshot.capabilities.map((c) => c.key))
  const roleKeys = new Set(snapshot.roles.map((r) => r.key))
  let skippedGrants = 0

  await db.transaction(async (tx) => {
    for (const cap of snapshot.capabilities) {
      await tx.insert(capabilities).values({
        key: cap.key, label: cap.label, description: cap.description, risk: cap.risk, protectedFlag: cap.protectedFlag,
      }).onConflictDoUpdate({
        target: capabilities.key,
        set: { label: cap.label, description: cap.description, risk: cap.risk, protectedFlag: cap.protectedFlag },
      })
    }
    for (const role of snapshot.roles) {
      await tx.insert(roles).values({
        key: role.key, label: role.label, track: role.track, rank: role.rank,
        systemFlag: role.systemFlag, description: role.description, activeFlag: role.activeFlag,
        defaultLanding: role.defaultLanding, homeCards: role.homeCards, updatedAt: new Date(),
      }).onConflictDoUpdate({
        target: roles.key,
        set: {
          label: role.label, track: role.track, rank: role.rank, systemFlag: role.systemFlag,
          description: role.description, activeFlag: role.activeFlag, defaultLanding: role.defaultLanding,
          homeCards: role.homeCards, updatedAt: new Date(),
        },
      })
    }
    await tx.delete(roleCapabilities)
    for (const grant of snapshot.grants) {
      if (!roleKeys.has(grant.roleKey) || !capKeys.has(grant.capabilityKey)) { skippedGrants++; continue }
      await tx.insert(roleCapabilities).values({
        roleKey: grant.roleKey, capabilityKey: grant.capabilityKey,
        scope: grant.scope || 'all', constraints: grant.constraints || {},
      })
    }
  })

  await recordPolicyVersion(`Rollback to policy version ${versionId}`, allowed.user.id)
  await audit({ actor: allowed.user, action: 'role.rollback', entity: 'policy_version', entityId: versionId, detail: { skippedGrants, reason: typeof body?.reason === 'string' ? body.reason.trim().slice(0, 300) : undefined }, request })
  return NextResponse.json({ ok: true, skippedGrants })
}
