import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { users } from '@/lib/db/schema'
import { getStaffUser } from '@/lib/auth'
import { audit } from '@/lib/audit'
import { isStaffAccountRole, recomputeAccess } from '@/lib/modes'

/** Self-service mode pause/resume. Staff accounts always keep both modes. */
export async function POST(request: Request) {
  const user = await getStaffUser()
  if (!user) return NextResponse.json({ error: 'Staff sign-in required.' }, { status: 403 })
  if (isStaffAccountRole(user.role)) {
    return NextResponse.json({ error: 'Staff accounts keep both modes.' }, { status: 400 })
  }

  const body = await request.json().catch(() => null)
  const mode = body?.mode === 'worker' || body?.mode === 'referrer' ? body.mode : null
  const action = body?.action === 'pause' || body?.action === 'resume' ? body.action : null
  if (!mode || !action) return NextResponse.json({ error: 'Choose pause or resume for a mode.' }, { status: 400 })

  const column = mode === 'worker' ? users.workerStatus : users.referrerStatus
  const current = String(mode === 'worker' ? user.workerStatus || 'none' : user.referrerStatus || 'none')
  if (action === 'pause' && current !== 'approved') {
    return NextResponse.json({ error: `Your ${mode} mode is not active.` }, { status: 409 })
  }
  if (action === 'resume' && current !== 'suspended') {
    return NextResponse.json({ error: `Your ${mode} mode is not suspended.` }, { status: 409 })
  }

  await db.update(users).set({ [mode === 'worker' ? 'workerStatus' : 'referrerStatus']: action === 'pause' ? 'suspended' : 'approved', updatedAt: new Date() }).where(eq(users.id, user.id))
  const derived = await recomputeAccess(user.id)
  await audit({
    actor: user,
    action: action === 'pause' ? 'mode.self_pause' : 'mode.self_resume',
    entity: 'user',
    entityId: user.id,
    detail: { mode, role: derived?.role ?? null, status: derived?.status ?? null },
    request,
  })
  return NextResponse.json({ ok: true, role: derived?.role ?? user.role, status: derived?.status ?? user.status })
}
