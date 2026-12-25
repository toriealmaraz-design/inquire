import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { capabilities, permissionGrants, users } from '@/lib/db/schema'
import { audit } from '@/lib/audit'
import { requireRoleEditor } from '@/lib/roles-admin'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const SCOPES = ['own', 'assigned', 'lane', 'team', 'all']
const RISK_BLOCKED = new Set(['high', 'critical'])

/**
 * Time-boxed individual grants. The temporary ceiling is enforced here at
 * write time (high/critical capabilities refused) and again in the
 * resolver. Reason is required; approver ≠ recipient (no self-grants).
 */
export async function POST(request: Request) {
  const allowed = await requireRoleEditor()
  if (!allowed.ok) return allowed.response
  const body = await request.json().catch(() => null)
  const userId = Number(body?.userId)
  const capability = typeof body?.capability === 'string' ? body.capability : ''
  const scope = typeof body?.scope === 'string' && SCOPES.includes(body.scope) ? body.scope : 'own'
  const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 500) : ''
  const days = Number(body?.days)
  if (!Number.isInteger(userId) || userId < 1) return NextResponse.json({ error: 'Choose a user.' }, { status: 400 })
  if (userId === allowed.user.id) return NextResponse.json({ error: 'You cannot grant permissions to yourself.' }, { status: 400 })
  if (!Number.isInteger(days) || days < 1 || days > 90) return NextResponse.json({ error: 'Duration must be 1–90 days.' }, { status: 400 })
  if (reason.length < 3) return NextResponse.json({ error: 'Give a reason for this temporary grant.' }, { status: 400 })

  const [cap] = await db.select().from(capabilities).where(eq(capabilities.key, capability)).limit(1)
  if (!cap) return NextResponse.json({ error: 'Capability not found.' }, { status: 404 })
  if (RISK_BLOCKED.has(cap.risk)) {
    return NextResponse.json({ error: `Temporary grants cannot include ${cap.risk}-risk capabilities (earned/temporary ceiling).` }, { status: 400 })
  }
  const [target] = await db.select({ id: users.id }).from(users).where(eq(users.id, userId)).limit(1)
  if (!target) return NextResponse.json({ error: 'User not found.' }, { status: 404 })

  const now = new Date()
  const [row] = await db.insert(permissionGrants).values({
    userId, capabilityKey: capability, scope, constraints: {}, reason,
    approverId: allowed.user.id, startsAt: now, expiresAt: new Date(now.getTime() + days * 86_400_000),
  }).returning({ id: permissionGrants.id })
  await audit({ actor: allowed.user, action: 'role.temp_grant', entity: 'user', entityId: userId, detail: { capability, scope, days, grantId: row.id, reason }, request })
  return NextResponse.json({ ok: true, grantId: row.id }, { status: 201 })
}

export async function DELETE(request: Request) {
  const allowed = await requireRoleEditor()
  if (!allowed.ok) return allowed.response
  const body = await request.json().catch(() => null)
  const grantId = Number(body?.grantId)
  if (!Number.isInteger(grantId) || grantId < 1) return NextResponse.json({ error: 'Choose a grant to revoke.' }, { status: 400 })
  const [grant] = await db.select().from(permissionGrants).where(eq(permissionGrants.id, grantId)).limit(1)
  if (!grant) return NextResponse.json({ error: 'Grant not found.' }, { status: 404 })
  await db.update(permissionGrants).set({ revokedAt: new Date() }).where(eq(permissionGrants.id, grantId))
  await audit({ actor: allowed.user, action: 'role.temp_grant_revoke', entity: 'user', entityId: grant.userId, detail: { capability: grant.capabilityKey, grantId }, request })
  return NextResponse.json({ ok: true })
}
