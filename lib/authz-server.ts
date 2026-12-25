import { NextResponse } from 'next/server'
import { getStaffUser, type AppUser } from '@/lib/auth'
import { can, principalOf, type Capability, type Principal } from '@/lib/authz'
import { legacySatisfies, loadEffectivePermissions } from '@/lib/authz-db'

export type Guarded = { ok: true; user: AppUser; principal: Principal } | { ok: false; response: NextResponse }

/**
 * Server-side capability check for every admin API. Routes must call this
 * before touching data — the UI hiding a button is never the protection.
 */
export async function guard(capability: Capability | string): Promise<Guarded> {
  const user = await getStaffUser()
  if (!user) {
    return { ok: false, response: NextResponse.json({ error: 'Sign in with a staff account to continue.' }, { status: 401 }) }
  }
  // Data-driven engine (Stage 1): when enabled, effective permissions come
  // from DB role assignments (union of grants, widest scope, invariants
  // enforced in the resolver). Falls back to legacy principal checks.
  const perms = await loadEffectivePermissions(user.id, user.role).catch(() => null)
  const allowed = perms ? legacySatisfies(perms, capability) : can(user.role, capability as Capability)
  if (!allowed) {
    return { ok: false, response: NextResponse.json({ error: 'Your role does not allow this action.' }, { status: 403 }) }
  }
  return { ok: true, user, principal: principalOf(user.role) }
}

/** Specialists may only read or update tickets assigned to them. */
export function ownsTicket(user: AppUser, principal: Principal, assignedTo: number | null): boolean {
  if (principal === 'specialist') return assignedTo === user.id
  return principal === 'owner' || principal === 'admin'
}

export function denied(message = 'You do not have permission to do that.'): NextResponse {
  return NextResponse.json({ error: message }, { status: 403 })
}
