import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { users } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { notifyUsers } from '@/lib/notify'
import { ensureNominationCase } from '@/lib/promotions'

/** Owner-only leaderboard nomination flag (promotion itself happens later, via the promotion queue). */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const allowed = await guard('manage_users')
  if (!allowed.ok) return allowed.response
  if (allowed.principal !== 'owner') {
    return NextResponse.json({ error: 'Only the owner can nominate for promotion review.' }, { status: 403 })
  }
  const { user } = allowed
  const id = Number((await context.params).id)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid user.' }, { status: 400 })

  const body = await request.json().catch(() => null)
  const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 500) : ''
  if (reason.length < 3) return NextResponse.json({ error: 'Give a short reason for the nomination.' }, { status: 400 })

  const [target] = await db.select({ id: users.id, name: users.name }).from(users).where(eq(users.id, id)).limit(1)
  if (!target) return NextResponse.json({ error: 'User not found.' }, { status: 404 })

  await db.update(users).set({
    nominatedAt: new Date(),
    nominatedBy: user.id,
    nominationReason: reason,
    updatedAt: new Date(),
  }).where(eq(users.id, id))
  // Stage 2: the nomination also opens (or reuses) a promotion case.
  await ensureNominationCase(id, reason, user.id).catch(() => null)
  await audit({ actor: user, action: 'leaderboard.nominate', entity: 'user', entityId: id, detail: { reason }, request })
  await notifyUsers([id], {
    title: 'Nominated for review',
    body: 'You were flagged by the owner for promotion review. No action is needed from you right now.',
    url: '/agent/dashboard',
    tag: 'nomination',
  })
  return NextResponse.json({ ok: true })
}
