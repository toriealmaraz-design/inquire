import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { users } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { notifyUsers } from '@/lib/notify'
import { isModeStatus, recomputeAccess, type ModeStatus } from '@/lib/modes'
import { loadOperationsConfig } from '@/lib/operations'

const ACTIONS = ['approve', 'reject', 'ask_info', 'suspend', 'resume', 'rates'] as const
type Action = (typeof ACTIONS)[number]

/**
 * Application decisions + per-mode suspend/resume + per-person rates.
 * Role/status are always re-derived server-side from mode statuses.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const allowed = await guard('manage_users')
  if (!allowed.ok) return allowed.response
  const { user: me } = allowed

  const id = Number((await context.params).id)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid user.' }, { status: 400 })
  const actorIsOwner = me.role === 'super_admin'
  if (id === me.id && !actorIsOwner) return NextResponse.json({ error: 'You cannot change your own modes or rates here.' }, { status: 400 })

  const body = await request.json().catch(() => null)
  const action = ACTIONS.includes(body?.action) ? (body.action as Action) : null
  if (!action) return NextResponse.json({ error: 'Choose an action.' }, { status: 400 })
  const mode = body?.mode === 'worker' || body?.mode === 'referrer' ? body.mode : null
  const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 500) : ''

  const [target] = await db.select().from(users).where(eq(users.id, id)).limit(1)
  if (!target) return NextResponse.json({ error: 'User not found.' }, { status: 404 })
  if (target.role === 'super_admin' && !actorIsOwner) {
    return NextResponse.json({ error: 'The owner account cannot be changed here.' }, { status: 403 })
  }

  const updates: Record<string, unknown> = { updatedAt: new Date() }
  let auditAction = 'application.update'
  let notify: { title: string; body: string } | null = null

  if (action === 'rates') {
    const ops = await loadOperationsConfig()
    const parseRate = (key: string, max: number, label: string) => {
      if (body[key] === undefined) return { include: false as const }
      if (body[key] === null || body[key] === '') return { include: true as const, value: null as string | null }
      const n = Number(body[key])
      if (!Number.isFinite(n) || n < 0 || n > max) return { include: true as const, error: `${label} must be between 0 and ${max} (%).` }
      return { include: true as const, value: n.toFixed(2) as string | null }
    }
    const commission = parseRate('commissionRatePercent', ops.commissionRateMaxPercent, 'Commission rate')
    if ('error' in commission) return NextResponse.json({ error: commission.error }, { status: 400 })
    const specialist = parseRate('specialistRatePercent', ops.specialistRateMaxPercent, 'Specialist rate')
    if ('error' in specialist) return NextResponse.json({ error: specialist.error }, { status: 400 })
    if (commission.include) updates.commissionRatePercent = commission.value
    if (specialist.include) updates.specialistRatePercent = specialist.value
    auditAction = 'user.rates'
  } else if (action === 'ask_info') {
    if (!reason) return NextResponse.json({ error: 'Write what you need from the applicant.' }, { status: 400 })
    updates.applicationNote = reason
    auditAction = 'application.ask_info'
    notify = { title: 'More information needed', body: reason }
  } else {
    if (!mode || !isModeStatus(mode === 'worker' ? target.workerStatus : target.referrerStatus)) {
      return NextResponse.json({ error: 'Choose a mode.' }, { status: 400 })
    }
    const current = (mode === 'worker' ? target.workerStatus : target.referrerStatus) as ModeStatus
    const column = mode === 'worker' ? 'workerStatus' : 'referrerStatus'
    if (action === 'approve') {
      if (current !== 'pending') return NextResponse.json({ error: 'This mode is not awaiting a decision.' }, { status: 409 })
      updates[column] = 'approved'
      updates.applicationNote = null
      auditAction = 'application.approve'
      notify = { title: 'Application approved', body: `Your ${mode} application was approved. Welcome aboard!` }
    } else if (action === 'reject') {
      if (current !== 'pending') return NextResponse.json({ error: 'This mode is not awaiting a decision.' }, { status: 409 })
      if (!reason) return NextResponse.json({ error: 'Give a reason for rejecting.' }, { status: 400 })
      updates[column] = 'rejected'
      updates.applicationNote = reason
      auditAction = 'application.reject'
      notify = { title: 'Application update', body: `Your ${mode} application was declined: ${reason}` }
    } else if (action === 'suspend') {
      if (current !== 'approved') return NextResponse.json({ error: 'Only an approved mode can be suspended.' }, { status: 409 })
      updates[column] = 'suspended'
      if (reason) updates.applicationNote = reason
      auditAction = 'mode.suspend'
      notify = { title: `${mode === 'worker' ? 'Worker' : 'Referrer'} mode suspended`, body: reason || 'Contact an admin for details.' }
    } else if (action === 'resume') {
      if (current !== 'suspended') return NextResponse.json({ error: 'Only a suspended mode can be resumed.' }, { status: 409 })
      updates[column] = 'approved'
      updates.applicationNote = null
      auditAction = 'mode.resume'
      notify = { title: `${mode === 'worker' ? 'Worker' : 'Referrer'} mode resumed`, body: 'Your access has been restored.' }
    }
  }

  await db.update(users).set(updates).where(eq(users.id, id))
  const derived = await recomputeAccess(id)

  await audit({
    actor: me,
    action: auditAction,
    entity: 'user',
    entityId: id,
    detail: { action, mode, reason: reason || undefined, role: derived?.role ?? null, status: derived?.status ?? null },
    request,
  })

  if (notify) {
    await notifyUsers([id], {
      title: notify.title,
      body: notify.body,
      url: derived?.role === 'agent' ? '/agent/dashboard' : '/dashboard',
      tag: 'application',
    })
  }

  return NextResponse.json({ ok: true, role: derived?.role ?? target.role, status: derived?.status ?? target.status })
}
