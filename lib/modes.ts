import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { users } from '@/lib/db/schema'

export type ModeStatus = 'none' | 'pending' | 'approved' | 'rejected' | 'suspended'

export const MODE_STATUSES: ModeStatus[] = ['none', 'pending', 'approved', 'rejected', 'suspended']

export function isModeStatus(value: unknown): value is ModeStatus {
  return typeof value === 'string' && (MODE_STATUSES as string[]).includes(value)
}

const STAFF_ROLES = ['super_admin', 'admin', 'academic_lead', 'it_graphics_lead']

export function isStaffAccountRole(role: string | null | undefined): boolean {
  return !!role && STAFF_ROLES.includes(role)
}

/**
 * Derive the system role + account status from approved participation modes.
 * Staff roles are never derived away. For everyone else:
 *  - worker approved            → field_specialist, active
 *  - else referrer approved     → agent, active
 *  - else any mode pending      → pending (role untouched)
 *  - else any mode requested    → disabled (nothing approved left)
 *  - no modes ever requested    → unchanged (legacy accounts)
 * Nothing the browser sends can set role/status directly — this runs
 * server-side after mode decisions.
 */
export function deriveAccess(input: {
  role: string | null
  status: string
  referrerStatus: ModeStatus
  workerStatus: ModeStatus
}): { role: string | null; status: string } {
  if (isStaffAccountRole(input.role)) return { role: input.role, status: input.status }
  if (input.workerStatus === 'approved') return { role: 'field_specialist', status: 'active' }
  if (input.referrerStatus === 'approved') return { role: 'agent', status: 'active' }
  if (input.workerStatus === 'pending' || input.referrerStatus === 'pending') {
    return { role: input.role ?? 'agent', status: 'pending' }
  }
  const requested = input.workerStatus !== 'none' || input.referrerStatus !== 'none'
  if (requested) return { role: input.role ?? 'agent', status: 'disabled' }
  return { role: input.role, status: input.status }
}

export async function recomputeAccess(userId: number): Promise<{ role: string | null; status: string } | null> {
  const [row] = await db.select({
    role: users.role,
    status: users.status,
    referrerStatus: users.referrerStatus,
    workerStatus: users.workerStatus,
  }).from(users).where(eq(users.id, userId)).limit(1)
  if (!row) return null
  const derived = deriveAccess({
    role: row.role,
    status: row.status,
    referrerStatus: (row.referrerStatus as ModeStatus) || 'none',
    workerStatus: (row.workerStatus as ModeStatus) || 'none',
  })
  if (derived.role !== row.role || derived.status !== row.status) {
    await db.update(users).set({ role: derived.role, status: derived.status, updatedAt: new Date() }).where(eq(users.id, userId))
  }
  return derived
}

export function canRefer(user: { referrerStatus?: string | null }): boolean {
  return user.referrerStatus === 'approved'
}

export function canWork(user: { workerStatus?: string | null }): boolean {
  return user.workerStatus === 'approved'
}
