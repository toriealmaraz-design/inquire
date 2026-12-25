import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { settings } from '@/lib/db/schema'
import { requireSuperAdmin } from '@/lib/auth'
import { guard } from '@/lib/authz-server'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'

const clean = (value: unknown, maxLength: number) => (typeof value === 'string' ? value.trim().slice(0, maxLength) : '')


// ?scope=admin (super admin): commission %. No contact handles are stored or returned.
export async function GET(request: Request) {
  const scopeAdmin = new URL(request.url).searchParams.get('scope') === 'admin'
  if (scopeAdmin) {
    if (!(await requireSuperAdmin())) return NextResponse.json({ error: 'Super admin access required.' }, { status: 403 })
    const [row] = await db.select({ commissionPercent: settings.commissionPercent }).from(settings).where(eq(settings.id, 1)).limit(1)
    return NextResponse.json({ commissionPercent: Number(row?.commissionPercent ?? 10) })
  }
  const allowed = await guard('manage_settings')
  if (!allowed.ok) return allowed.response
  return NextResponse.json({})
}

// Super admin: update only the fields that were sent
export async function PATCH(request: Request) {
  if (!(await requireSuperAdmin())) {
    return NextResponse.json({ error: 'Super admin access required.' }, { status: 403 })
  }
  try {
    const body = await request.json()
    const values: Partial<typeof settings.$inferInsert> = { updatedAt: new Date() }
    if (typeof body.logoUrl === 'string') values.logoUrl = clean(body.logoUrl, 1000)
    if (typeof body.faviconUrl === 'string') values.faviconUrl = clean(body.faviconUrl, 1000)
    if (body.commissionPercent !== undefined) {
      const pct = Number(body.commissionPercent)
      if (!Number.isFinite(pct) || pct < 0 || pct > 100) {
        return NextResponse.json({ error: 'Commission must be between 0 and 100%.' }, { status: 400 })
      }
      values.commissionPercent = pct.toFixed(2)
    }

    await db.insert(settings).values({ id: 1, ...values }).onConflictDoUpdate({ target: settings.id, set: values })

    const [row] = await db.select({ commissionPercent: settings.commissionPercent }).from(settings).where(eq(settings.id, 1)).limit(1)
    return NextResponse.json({ commissionPercent: Number(row?.commissionPercent ?? 10) })
  } catch (error) {
    logError('Settings PATCH error:')
    return NextResponse.json({ error: 'Failed to save settings.' }, { status: 500 })
  }
}
