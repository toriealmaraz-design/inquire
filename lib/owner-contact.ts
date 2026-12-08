import type { AppUser } from '@/lib/auth'
import { isLeadRole, principalOf } from '@/lib/authz'
import { hasGranular, loadEffectivePermissions } from '@/lib/authz-db'

/**
 * Who may message the Owner directly (Stage C "owner.contact" capability).
 * With the role engine on, the DB capability decides (seeded: Owner +
 * Admin roles only; the Owner can grant/revoke it in the role editor).
 * With the engine off, the legacy equivalent applies: Owner and non-lead
 * Admins — lane leads are excluded until granted via the editor + engine.
 */
export async function userHasOwnerContact(user: AppUser): Promise<boolean> {
  const perms = await loadEffectivePermissions(user.id, user.role).catch(() => null)
  if (perms) return hasGranular(perms, 'owner.contact')
  const principal = principalOf(user.role)
  if (principal === 'owner') return true
  if (principal === 'admin') return !isLeadRole(user.role)
  return false
}
