import { and, eq, isNull, or, sql, type SQL } from 'drizzle-orm'
import { db } from '@/lib/db'
import { capabilities, permissionGrants, roleCapabilities, roles, userRoleAssignments, users } from '@/lib/db/schema'
import { submissions } from '@/lib/db/schema'
import { loadOperationsConfig } from '@/lib/operations'
import { LEGACY_CAP_MAP } from '@/lib/roles-seed'
import { logError } from '@/lib/log'

export type Scope = 'own' | 'assigned' | 'lane' | 'team' | 'all' | 'deny'

export const SCOPE_RANK: Record<Scope, number> = { own: 0, assigned: 1, lane: 2, team: 3, all: 4, deny: -1 }

export type EffectivePerms = {
  grants: Map<string, { scope: Scope; constraints: Record<string, unknown> }>
}

const RISK_RANK: Record<string, number> = { low: 0, medium: 1, high: 2, critical: 3 }

/**
 * Invariant ceiling: EARNED and TEMPORARY assignments can never carry
 * high-risk or critical capabilities, even if an Owner edits the role.
 * Pure helper (also used by tests).
 */
export function applyCeiling(
  caps: { key: string; risk: string }[],
  source: string,
): string[] {
  if (source === 'appointed') return caps.map((c) => c.key)
  return caps.filter((c) => (RISK_RANK[c.risk] ?? 0) < 2).map((c) => c.key)
}

/** Invariant: removing this user would leave zero active Owners. */
export function wouldRemoveLastOwner(activeOwnerIds: number[], targetId: number): boolean {
  return activeOwnerIds.includes(targetId) && activeOwnerIds.length <= 1
}

export async function rolesEngineEnabled(): Promise<boolean> {
  const ops = await loadOperationsConfig()
  return ops.rolesEngineEnabled === true
}

type GrantRow = { capability: string; scope: string; constraints: Record<string, unknown> | null; risk: string; source: string }

/**
 * Effective permissions from DB assignments + time-boxed grants.
 * Returns null when the engine is off or the tables are unavailable
 * (callers fall back to the legacy principal checks).
 */
export async function loadEffectivePermissions(userId: number, userRole?: string | null): Promise<EffectivePerms | null> {
  try {
    const ops = await loadOperationsConfig()
    if (!ops.rolesEngineEnabled) return null

    const now = new Date()
    const liveWindow = and(
      or(isNull(userRoleAssignments.startsAt), sql`${userRoleAssignments.startsAt} <= ${now}`)!,
      or(isNull(userRoleAssignments.endsAt), sql`${userRoleAssignments.endsAt} > ${now}`)!,
    )

    const baseRows = await db
      .select({
        capability: roleCapabilities.capabilityKey,
        scope: roleCapabilities.scope,
        constraints: roleCapabilities.constraints,
        risk: capabilities.risk,
        source: userRoleAssignments.source,
        roleKey: userRoleAssignments.roleKey,
      })
      .from(userRoleAssignments)
      .innerJoin(roleCapabilities, eq(roleCapabilities.roleKey, userRoleAssignments.roleKey))
      .innerJoin(capabilities, eq(capabilities.key, roleCapabilities.capabilityKey))
      .where(and(
        eq(userRoleAssignments.userId, userId),
        eq(roles.activeFlag, true),
        or(eq(userRoleAssignments.status, 'active'), eq(userRoleAssignments.status, 'probation'))!,
        liveWindow!,
      ))

    const grants: GrantRow[] = baseRows.map((r) => ({
      capability: r.capability,
      scope: r.scope,
      constraints: (r.constraints as Record<string, unknown>) || {},
      risk: r.risk,
      source: r.source,
    }))

    // Lane-lead toggle: Admin assignments resolve through the lane role instead.
    const laneRole = ops.laneLeadScoped
      ? userRole === 'academic_lead' ? 'lane_lead_academic'
        : userRole === 'it_graphics_lead' ? 'lane_lead_media'
          : null
      : null
    if (laneRole) {
      for (let i = grants.length - 1; i >= 0; i--) {
        if (baseRows[i].roleKey === 'admin') grants.splice(i, 1)
      }
      const laneRows = await db.select({
        capability: roleCapabilities.capabilityKey,
        scope: roleCapabilities.scope,
        constraints: roleCapabilities.constraints,
        risk: capabilities.risk,
      }).from(roleCapabilities)
        .innerJoin(roles, eq(roles.key, roleCapabilities.roleKey))
        .innerJoin(capabilities, eq(capabilities.key, roleCapabilities.capabilityKey))
        .where(and(eq(roleCapabilities.roleKey, laneRole), eq(roles.activeFlag, true)))
      for (const r of laneRows) {
        grants.push({ capability: r.capability, scope: r.scope, constraints: (r.constraints as Record<string, unknown>) || {}, risk: r.risk, source: 'appointed' })
      }
    }

    const extraGrants = await db.select({
      capability: permissionGrants.capabilityKey,
      scope: permissionGrants.scope,
      constraints: permissionGrants.constraints,
      risk: capabilities.risk,
    }).from(permissionGrants)
      .innerJoin(capabilities, eq(capabilities.key, permissionGrants.capabilityKey))
      .where(and(
        eq(permissionGrants.userId, userId),
        sql`${permissionGrants.revokedAt} is null`,
        sql`${permissionGrants.startsAt} <= now()`,
        sql`${permissionGrants.expiresAt} > now()`,
      ))
    for (const g of extraGrants) {
      grants.push({ capability: g.capability, scope: g.scope, constraints: (g.constraints as Record<string, unknown>) || {}, risk: g.risk, source: 'temporary' })
    }

    const merged = new Map<string, { scope: Scope; constraints: Record<string, unknown> }>()
    const denied = new Set<string>()
    for (const g of grants) {
      if (g.scope === 'deny') { denied.add(g.capability); continue }
      if (g.source !== 'appointed' && (RISK_RANK[g.risk] ?? 0) >= 2) continue // earned/temporary ceiling
      const scope = (SCOPE_RANK[g.scope as Scope] !== undefined ? g.scope : 'all') as Scope
      const existing = merged.get(g.capability)
      if (!existing || SCOPE_RANK[scope] > SCOPE_RANK[existing.scope]) {
        merged.set(g.capability, { scope, constraints: g.constraints || {} })
      }
    }
    for (const cap of denied) merged.delete(cap)
    return { grants: merged }
  } catch (error) {
    logError('Effective permissions load failed (falling back to legacy checks):')
    return null
  }
}

export function hasGranular(perms: EffectivePerms, key: string): boolean {
  return perms.grants.has(key)
}

export function widestScope(perms: EffectivePerms, key: string): Scope | null {
  return perms.grants.get(key)?.scope ?? null
}

/** Legacy coarse capability → granular keys that satisfy it (any-of). */
export function legacySatisfies(perms: EffectivePerms, legacyCap: string): boolean {
  const keys = LEGACY_CAP_MAP[legacyCap] ?? [legacyCap]
  return keys.some((k) => perms.grants.has(k))
}

/**
 * Scope condition for ticket queries. Returns undefined for unrestricted,
 * a Drizzle condition for restricted scopes, or `false` SQL for none.
 * Lane/team restrict by the user's field (or lane constraint).
 */
export function ticketScopeCondition(
  perms: EffectivePerms,
  user: { id: number; field?: string | null },
  capability = 'tickets.view',
): SQL | undefined {
  const grant = perms.grants.get(capability)
  if (!grant) return sql`false`
  switch (grant.scope) {
    case 'all':
    case 'team':
      return undefined
    case 'lane': {
      const lane = typeof grant.constraints.lane === 'string' ? grant.constraints.lane : user.field
      return lane ? eq(submissions.category, lane) : sql`false`
    }
    case 'assigned':
    case 'own':
      return eq(submissions.assignedTo, user.id)
    default:
      return sql`false`
  }
}

export async function activeOwnerCount(): Promise<number> {
  const rows = await db.select({ id: users.id }).from(users).where(and(eq(users.role, 'super_admin'), eq(users.status, 'active')))
  return rows.length
}
