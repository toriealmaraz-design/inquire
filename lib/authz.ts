/**
 * Spec roles map onto the role strings already stored in public.users:
 *   owner      -> super_admin
 *   admin      -> admin, academic_lead, it_graphics_lead
 *   specialist -> field_specialist
 *   agent      -> referral portal only (not an admin role)
 *
 * This module is intentionally dependency-free so client components can import
 * it without pulling the database into their bundle.
 */
export type Principal = 'owner' | 'admin' | 'specialist' | 'none'

export type Capability =
  | 'manage_users'
  | 'delete_data'
  | 'export_users'
  | 'manage_settings'
  | 'manage_tickets'
  | 'view_assigned_tickets'
  | 'update_assigned_ticket'
  | 'view_all_tickets'
  | 'assign_tickets'
  | 'record_payments'
  | 'view_clients'
  | 'reveal_contacts'
  | 'view_specialists'
  | 'view_reports'
  | 'view_exports'
  | 'view_audit'

export const OWNER_ROLE = 'super_admin'
export const ADMIN_ROLES_SPEC = ['admin', 'academic_lead', 'it_graphics_lead']
export const SPECIALIST_ROLE = 'field_specialist'

export function principalOf(role: string | null | undefined): Principal {
  if (!role) return 'none'
  if (role === OWNER_ROLE) return 'owner'
  if (ADMIN_ROLES_SPEC.includes(role)) return 'admin'
  if (role === SPECIALIST_ROLE) return 'specialist'
  return 'none'
}

const CAPABILITIES: Record<Principal, Capability[]> = {
  owner: [
    'manage_users', 'delete_data', 'export_users', 'manage_settings', 'manage_tickets',
    'view_assigned_tickets', 'update_assigned_ticket', 'view_all_tickets', 'assign_tickets',
    'record_payments', 'view_clients', 'reveal_contacts', 'view_specialists', 'view_reports',
    'view_exports', 'view_audit',
  ],
  // Everything except permanent deletion and exporting user accounts.
  admin: [
    'manage_users', 'manage_settings', 'manage_tickets', 'view_assigned_tickets',
    'update_assigned_ticket', 'view_all_tickets', 'assign_tickets', 'record_payments',
    'view_clients', 'reveal_contacts', 'view_specialists', 'view_reports', 'view_exports', 'view_audit',
  ],
  specialist: ['view_assigned_tickets', 'update_assigned_ticket', 'view_all_tickets'],
  none: [],
}

export function can(role: string | null | undefined, capability: Capability): boolean {
  return CAPABILITIES[principalOf(role)].includes(capability)
}

export function capabilitiesOf(role: string | null | undefined): Capability[] {
  return CAPABILITIES[principalOf(role)]
}

export type DashboardPermissions = {
  principal: Principal
  roleLabel: string
  capabilities: Capability[]
}

export function permissionsFor(role: string | null | undefined): DashboardPermissions {
  const principal = principalOf(role)
  return {
    principal,
    roleLabel: principal === 'owner' ? 'Owner' : principal === 'admin' ? 'Admin' : principal === 'specialist' ? 'Specialist' : 'Dashboard',
    capabilities: CAPABILITIES[principal],
  }
}

export function isStaffRole(role: string | null | undefined): boolean {
  return principalOf(role) !== 'none'
}

export function isOwnerRole(role: string | null | undefined): boolean {
  return principalOf(role) === 'owner'
}

export function isLeadRole(role: string | null | undefined): boolean {
  return role === 'academic_lead' || role === 'it_graphics_lead'
}

export function isAgentRole(role: string | null | undefined): boolean {
  return role === 'agent'
}

/** Portal access: any staff principal plus referral agents. */
export function isPortalRole(role: string | null | undefined): boolean {
  return principalOf(role) !== 'none' || role === 'agent'
}

export function roleLabelOf(role: string | null | undefined): string {
  return role === 'super_admin' ? 'Super Admin'
    : role === 'admin' ? 'Admin'
      : role === 'academic_lead' || role === 'it_graphics_lead' ? 'Lead'
        : role === 'field_specialist' ? 'Specialist'
          : 'Agent'
}
