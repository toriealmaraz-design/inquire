import { NextResponse } from 'next/server'
import { desc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { flaggedContacts } from '@/lib/db/schema'
import { guard as capabilityGuard } from '@/lib/authz-server'
import { contactKey, detectPhone, maskPhone, containsContact } from '@/lib/phone'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const clean = (value: unknown, max: number) => (typeof value === 'string' ? value.trim().slice(0, max) : '')

async function guard() {
  const result = await capabilityGuard('manage_tickets')
  return result.ok ? result.user : null
}

// Admin-only list. Before the setup SQL is re-run the table may not exist —
// return an empty list with a warning instead of taking down the dashboard.
export async function GET() {
  if (!(await guard())) return NextResponse.json({ error: 'Admin access required.' }, { status: 403 })
  try {
    const rows = await db.select().from(flaggedContacts).orderBy(desc(flaggedContacts.createdAt)).limit(200)
    return NextResponse.json({ flags: rows })
  } catch (error) {
    logError('Flagged contacts unavailable:')
    return NextResponse.json({ flags: [], warning: 'Run supabase_setup.sql to create flagged_contacts.' })
  }
}

export async function POST(request: Request) {
  const user = await guard()
  if (!user) return NextResponse.json({ error: 'Admin access required.' }, { status: 403 })

  const body = await request.json().catch(() => null)
  const phone = clean(body?.phone, 80)
  const key = contactKey(phone)
  if (!phone || !key) return NextResponse.json({ error: 'Enter a valid phone number or handle.' }, { status: 400 })

  const reason = clean(body?.reason, 120) || 'High risk'
  const note = clean(body?.note, 500) || null
  try {
    const inserted = await db
      .insert(flaggedContacts)
      .values({ phone, phoneKey: key, reason, note, createdBy: user.id })
      .onConflictDoNothing()
      .returning()
    if (inserted.length) return NextResponse.json({ flag: inserted[0] }, { status: 201 })
    const [existing] = await db.select().from(flaggedContacts).where(eq(flaggedContacts.phoneKey, key)).limit(1)
    return NextResponse.json({ flag: existing })
  } catch (error) {
    logError('Flag save failed:')
    return NextResponse.json({ error: 'Could not save the flag. Run supabase_setup.sql first.' }, { status: 500 })
  }
}

export async function DELETE(request: Request) {
  if (!(await guard())) return NextResponse.json({ error: 'Admin access required.' }, { status: 403 })
  const body = await request.json().catch(() => null)
  const id = Number(body?.id)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Valid id required.' }, { status: 400 })
  try {
    await db.delete(flaggedContacts).where(eq(flaggedContacts.id, id))
    return NextResponse.json({ ok: true })
  } catch (error) {
    logError('Flag delete failed:')
    return NextResponse.json({ error: 'Could not remove the flag.' }, { status: 500 })
  }
}
