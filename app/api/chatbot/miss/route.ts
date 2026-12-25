import { NextResponse } from 'next/server'
import { desc, eq, inArray } from 'drizzle-orm'
import { db } from '@/lib/db'
import { chatbotMisses } from '@/lib/db/schema'
import { requireSuperAdmin } from '@/lib/auth'
import { clientIp } from '@/lib/audit'
import { recordMiss } from '@/lib/nexa-retrieval'
import { consumeRateLimit } from '@/lib/rate-limit'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const STATUSES = new Set(['pending', 'approved', 'rejected'])

// Public: record a grouped, redacted question Nexa could not answer.
export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const question = typeof body?.question === 'string' ? body.question.trim().replace(/\s+/g, ' ').slice(0, 300) : ''
  if (question.length < 3) return NextResponse.json({ ok: false }, { status: 400 })

  const ip = clientIp(request) || 'unknown'
  const limit = await consumeRateLimit(`nexa:miss:${ip}`, 90, 3600)
  if (!limit.allowed) return NextResponse.json({ ok: false }, { status: 429 })

  await recordMiss(question)
  return NextResponse.json({ ok: true })
}

// Super admin: pending learning queue, most-asked groups first.
export async function GET() {
  if (!(await requireSuperAdmin())) return NextResponse.json({ error: 'Super admin access required.' }, { status: 403 })
  try {
    const rows = await db
      .select()
      .from(chatbotMisses)
      .where(eq(chatbotMisses.status, 'pending'))
      .orderBy(desc(chatbotMisses.hits), desc(chatbotMisses.lastAt))
      .limit(25)
    return NextResponse.json(rows)
  } catch (error) {
    // Allows the settings screen to keep working before the §25 N slice.
    logError('Pending miss load failed; falling back to all misses:')
    const rows = await db.select().from(chatbotMisses).orderBy(desc(chatbotMisses.hits), desc(chatbotMisses.lastAt)).limit(25)
    return NextResponse.json(rows)
  }
}

// Super admin: move misses through the learning workflow without deleting
// the grouped hit counts.
export async function PATCH(request: Request) {
  if (!(await requireSuperAdmin())) return NextResponse.json({ error: 'Super admin access required.' }, { status: 403 })
  const body = await request.json().catch(() => null)
  const rawIds = Array.isArray(body?.ids) ? body.ids : typeof body?.id === 'number' ? [body.id] : []
  const ids = rawIds.map(Number).filter((id: number) => Number.isInteger(id) && id > 0).slice(0, 100)
  const status = typeof body?.status === 'string' && STATUSES.has(body.status) ? body.status : null
  if (!ids.length || !status) return NextResponse.json({ error: 'Choose a miss and a valid status.' }, { status: 400 })

  const rows = await db
    .update(chatbotMisses)
    .set({ status })
    .where(inArray(chatbotMisses.id, ids))
    .returning({ id: chatbotMisses.id })
  return NextResponse.json({ ok: true, count: rows.length })
}

// Backwards-compatible dismiss: reject (soft-delete) instead of erasing hits.
export async function DELETE(request: Request) {
  if (!(await requireSuperAdmin())) return NextResponse.json({ error: 'Super admin access required.' }, { status: 403 })
  const body = await request.json().catch(() => null)
  const ids = Array.isArray(body?.ids) ? body.ids.map(Number).filter(Number.isInteger) : []
  if (ids.length) {
    try {
      await db.update(chatbotMisses).set({ status: 'rejected' }).where(inArray(chatbotMisses.id, ids))
    } catch {
      await db.delete(chatbotMisses).where(inArray(chatbotMisses.id, ids))
    }
  }
  return NextResponse.json({ ok: true })
}
