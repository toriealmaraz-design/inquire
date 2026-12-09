import { NextResponse } from 'next/server'
import { and, eq, inArray, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { capabilities, policyVersions, roleCapabilities, roles, userRoleAssignments, type RoleRow } from '@/lib/db/schema'
import { guard, type Guarded } from '@/lib/authz-server'
import { hasGranular, loadEffectivePermissions } from '@/lib/authz-db'
import { createClient } from '@/lib/supabase/server'
import { logError } from '@/lib/log'

/**
 * Stage 2 role-editor backend: owner-only gate (plus the granular
 * settings.roles capability when the engine is on), AAL2 for mutations,
 * rank protection, grant invariants, and policy-version capture after
 * every change. Pure validation helpers are exported for tests.
 */

export function legacyRankOf(role: string | null | undefined): number {
  switch (role) {
    case 'super_admin': return 100
    case 'admin':
    case 'academic_lead':
    case 'it_graphics_lead': return 80
    case 'field_specialist': return 50
    case 'agent': return 40
    default: return 0
  }
}

/** Highest active/probation assignment rank for a user; legacy stored role as fallback. */
export async function actorTopRank(userId: number, legacyRole?: string | null): Promise<number> {
  try {
    const now = new Date()
    const rows = await db.select({ rank: roles.rank })
      .from(userRoleAssignments)
      .innerJoin(roles, eq(roles.key, userRoleAssignments.roleKey))
      .where(and(
        eq(userRoleAssignments.userId, userId),
        inArray(userRoleAssignments.status, ['active', 'probation']),
        sql`(${userRoleAssignments.startsAt} is null or ${userRoleAssignments.startsAt} <= ${now})`,
        sql`(${userRoleAssignments.endsAt} is null or ${userRoleAssignments.endsAt} > ${now})`,
      ))
    const fromDb = rows.reduce((max, r) => Math.max(max, r.rank), 0)
    return Math.max(fromDb, legacyRankOf(legacyRole))
  } catch {
    return legacyRankOf(legacyRole)
  }
}

/** Rank protection: you may only assign roles below your own rank (owners may also grant Owner). */
export function canAssignRole(actorRank: number, targetRank: number): boolean {
  return targetRank < actorRank || (actorRank >= 100 && targetRank >= 100)
}

/** Capabilities community-track roles can never hold (contact/brief text, money movement, bulk export). */
export const COMMUNITY_DENY_CAPS = new Set([
  'clients.reveal',
  'clients.delete_data',
  'exports.run',
  'users.export',
  'data.delete',
  'money.payouts',
  'money.specialist_payouts',
  'money.refunds',
  'owner.contact',
])

/** Grant invariants. Returns an error message, or null when the grant is allowed. */
export function validateGrant(input: {
  roleKey: string
  roleTrack: string
  capability: string
  capabilityRisk: string
  scope: string
}): string | null {
  if (input.capabilityRisk === 'critical' && input.roleKey !== 'owner') {
    return 'Critical capabilities can only be granted to the Owner role.'
  }
  if (input.roleTrack === 'community' && COMMUNITY_DENY_CAPS.has(input.capability)) {
    return `Community roles can never hold ${input.capability} (contact/brief privacy and money movement are staff-only).`
  }
  return null
}

/**
 * MFA gate for editor mutations. If the account has a verified factor,
 * the session must be AAL2 (mirrors the middleware rule). Critical
 * mutations additionally require a factor to be enrolled at all.
 */
export async function requireAal2(opts: { factorRequired?: boolean } = {}): Promise<{ ok: true } | { ok: false; response: NextResponse }> {
  try {
    const supabase = await createClient()
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    if (data?.nextLevel === 'aal2' && data.currentLevel !== 'aal2') {
      return { ok: false, response: NextResponse.json({ error: 'Two-factor verification required for this change.', code: 'mfa_required' }, { status: 403 }) }
    }
    if (opts.factorRequired && data?.nextLevel !== 'aal2') {
      return { ok: false, response: NextResponse.json({ error: 'Enrol two-factor authentication (Auth → MFA) before making critical role changes.', code: 'mfa_enrolment_required' }, { status: 403 }) }
    }
  } catch {
    // Older Supabase clients without MFA support should not block access
    // (same fallback as the middleware).
  }
  return { ok: true }
}

export type RoleEditorGate = { ok: true; user: Extract<Guarded, { ok: true }>['user'] } | { ok: false; response: NextResponse }

/** Owner-only editor gate; with the engine on, settings.roles is also required. */
export async function requireRoleEditor(): Promise<RoleEditorGate> {
  const allowed = await guard('manage_settings')
  if (!allowed.ok) return allowed
  if (allowed.principal !== 'owner') {
    return { ok: false, response: NextResponse.json({ error: 'Only the owner can edit roles and permissions.' }, { status: 403 }) }
  }
  const perms = await loadEffectivePermissions(allowed.user.id, allowed.user.role).catch(() => null)
  if (perms && !hasGranular(perms, 'settings.roles')) {
    return { ok: false, response: NextResponse.json({ error: 'Your role does not allow this action.' }, { status: 403 }) }
  }
  return { ok: true, user: allowed.user }
}

export type CatalogSnapshot = {
  roles: Array<Pick<RoleRow, 'key' | 'label' | 'track' | 'rank' | 'systemFlag' | 'description' | 'activeFlag' | 'defaultLanding' | 'homeCards'>>
  capabilities: Array<{ key: string; label: string; description: string | null; risk: string; protectedFlag: boolean }>
  grants: Array<{ roleKey: string; capabilityKey: string; scope: string; constraints: Record<string, unknown> }>
}

export async function captureCatalog(): Promise<CatalogSnapshot> {
  const [roleRows, capRows, grantRows] = await Promise.all([
    db.select().from(roles),
    db.select().from(capabilities),
    db.select().from(roleCapabilities),
  ])
  return {
    roles: roleRows.map((r) => ({
      key: r.key, label: r.label, track: r.track, rank: r.rank, systemFlag: r.systemFlag,
      description: r.description, activeFlag: r.activeFlag, defaultLanding: r.defaultLanding, homeCards: r.homeCards,
    })),
    capabilities: capRows.map((c) => ({ key: c.key, label: c.label, description: c.description, risk: c.risk, protectedFlag: c.protectedFlag })),
    grants: grantRows.map((g) => ({
      roleKey: g.roleKey, capabilityKey: g.capabilityKey, scope: g.scope,
      constraints: (g.constraints as Record<string, unknown>) || {},
    })),
  }
}

/** Append a policy version after a mutation. Best-effort: never fails the mutation. */
export async function recordPolicyVersion(reason: string, actorId: number): Promise<number | null> {
  try {
    const snapshot = await captureCatalog()
    const [row] = await db.insert(policyVersions).values({ snapshot, reason, createdBy: actorId }).returning({ id: policyVersions.id })
    return row?.id ?? null
  } catch (error) {
    logError('Policy version capture failed:')
    return null
  }
}
