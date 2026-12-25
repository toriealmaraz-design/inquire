import { NextResponse } from 'next/server'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { getStorageHealth } from '@/lib/storage/health'
import { runDeliverableCleanup } from '@/lib/storage/cleanup'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Owner storage health: usage vs plan limit, files due for deletion, largest tickets. */
export async function GET() {
  const allowed = await guard('manage_settings')
  if (!allowed.ok) return allowed.response
  if (allowed.principal !== 'owner') return NextResponse.json({ error: 'Only the owner can view storage health.' }, { status: 403 })
  const health = await getStorageHealth()
  return NextResponse.json(health)
}

/** Owner-only immediate retention sweep (same code as the weekly cron). */
export async function POST(request: Request) {
  const allowed = await guard('manage_settings')
  if (!allowed.ok) return allowed.response
  if (allowed.principal !== 'owner') return NextResponse.json({ error: 'Only the owner can run storage cleanup.' }, { status: 403 })
  const body = await request.json().catch(() => null)
  if (body?.action !== 'delete_expired') return NextResponse.json({ error: 'Choose action delete_expired.' }, { status: 400 })
  const result = await runDeliverableCleanup()
  await audit({ actor: allowed.user, action: 'storage.delete_expired', entity: 'deliverable_files', entityId: 'cleanup', detail: result, request })
  const health = await getStorageHealth()
  return NextResponse.json({ ok: true, ...result, health })
}
