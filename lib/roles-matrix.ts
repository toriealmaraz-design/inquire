import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { roleCapabilities, roles } from '@/lib/db/schema'
import { capabilitiesOf, principalOf } from '@/lib/authz'
import { INTENTIONAL_DIFFS, LEGACY_CAP_MAP, LEGACY_GRANULAR_EXTRAS } from '@/lib/roles-seed'
import { loadOperationsConfig } from '@/lib/operations'

export type MatrixDiff = {
  storedRole: string
  catalogRole: string
  capability: string
  legacy: boolean
  current: boolean
  intentional: boolean
}

const STORED_ROLES = ['super_admin', 'admin', 'academic_lead', 'it_graphics_lead', 'field_specialist', 'agent']

function catalogRoleFor(storedRole: string, laneScoped: boolean): string {
  switch (storedRole) {
    case 'super_admin': return 'owner'
    case 'admin': return 'admin'
    case 'academic_lead': return laneScoped ? 'lane_lead_academic' : 'admin'
    case 'it_graphics_lead': return laneScoped ? 'lane_lead_media' : 'admin'
    case 'field_specialist': return 'specialist'
    default: return 'referrer'
  }
}

/** Legacy granular set for a stored role, from the code matrix in lib/authz. */
export function legacyGranularSet(storedRole: string): Set<string> {
  const out = new Set<string>()
  for (const cap of capabilitiesOf(storedRole)) {
    for (const granular of LEGACY_CAP_MAP[cap] || [cap]) out.add(granular)
  }
  const principal = principalOf(storedRole)
  const extraKey = principal !== 'none' ? principal : storedRole
  for (const key of LEGACY_GRANULAR_EXTRAS[extraKey] || []) out.add(key)
  return out
}

/**
 * Compare the legacy code matrix against the seeded DB catalog.
 * `ok` is true when every difference is on the intentional allow-list.
 */
export async function computeMatrixDiff() {
  const ops = await loadOperationsConfig()
  const grantRows = await db.select({
    roleKey: roleCapabilities.roleKey,
    capabilityKey: roleCapabilities.capabilityKey,
    scope: roleCapabilities.scope,
  }).from(roleCapabilities)
  const catalogRoles = await db.select({ key: roles.key }).from(roles).where(eq(roles.activeFlag, true))
  const activeRoleKeys = new Set(catalogRoles.map((r) => r.key))

  const capsByRole = new Map<string, Set<string>>()
  for (const g of grantRows) {
    if (g.scope === 'deny') continue
    if (!capsByRole.has(g.roleKey)) capsByRole.set(g.roleKey, new Set())
    capsByRole.get(g.roleKey)!.add(g.capabilityKey)
  }

  const diffs: MatrixDiff[] = []
  for (const storedRole of STORED_ROLES) {
    const catalogRole = catalogRoleFor(storedRole, ops.laneLeadScoped === true)
    const legacy = legacyGranularSet(storedRole)
    const current = activeRoleKeys.has(catalogRole) ? (capsByRole.get(catalogRole) || new Set<string>()) : new Set<string>()
    const all = new Set([...legacy, ...current])
    for (const capability of all) {
      const inLegacy = legacy.has(capability)
      const inCurrent = current.has(capability)
      if (inLegacy === inCurrent) continue
      const intentional = INTENTIONAL_DIFFS.some(
        (d) => d.capability === capability && (d.role === storedRole || d.role === catalogRole),
      )
      diffs.push({ storedRole, catalogRole, capability, legacy: inLegacy, current: inCurrent, intentional })
    }
  }

  return {
    diffs,
    intentionalCount: diffs.filter((d) => d.intentional).length,
    unexpectedCount: diffs.filter((d) => !d.intentional).length,
    ok: diffs.every((d) => d.intentional),
    laneLeadScoped: ops.laneLeadScoped === true,
    rolesEngineEnabled: ops.rolesEngineEnabled === true,
  }
}
