import { db } from '@/lib/db'
import { auditLogs } from '@/lib/db/schema'
import type { AppUser } from '@/lib/auth'
import { logError } from '@/lib/log'

export type AuditInput = {
  actor?: Pick<AppUser, 'id' | 'email' | 'role'> | null
  action: string
  entity?: string
  entityId?: string | number | null
  detail?: unknown
  request?: Request
}

export function clientIp(request?: Request): string | null {
  if (!request) return null
  const forwarded = request.headers.get('x-forwarded-for')
  const ip = forwarded ? forwarded.split(',')[0]?.trim() : request.headers.get('x-real-ip')
  return ip ? ip.slice(0, 80) : null
}

/**
 * Append-only audit trail. Never throws into the caller: failing to write an
 * audit row must not silently turn a failed action into a success, but it must
 * not block a legitimate action either — the failure is logged loudly instead.
 */
export async function audit(input: AuditInput): Promise<void> {
  try {
    await db.insert(auditLogs).values({
      actorId: input.actor?.id ?? null,
      actorEmail: input.actor?.email?.slice(0, 255) ?? null,
      actorRole: input.actor?.role?.slice(0, 50) ?? null,
      action: input.action.slice(0, 80),
      entity: input.entity?.slice(0, 60) ?? null,
      entityId: input.entityId == null ? null : String(input.entityId).slice(0, 80),
      detail: (input.detail ?? null) as Record<string, unknown> | null,
      ip: clientIp(input.request),
      userAgent: input.request?.headers.get('user-agent')?.slice(0, 300) ?? null,
    })
  } catch (error) {
    logError('Audit write failed:')
  }
}
