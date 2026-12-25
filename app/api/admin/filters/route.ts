import { NextResponse } from 'next/server'
import { and, desc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { savedFilters } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'

export const runtime = 'nodejs'

export async function GET(request: Request) {
  const allowed = await guard('view_all_tickets')
  if (!allowed.ok) return allowed.response
  const scope = (new URL(request.url).searchParams.get('scope') || 'tickets').slice(0, 40)
  const rows = await db
    .select()
    .from(savedFilters)
    .where(and(eq(savedFilters.userId, allowed.user.id), eq(savedFilters.scope, scope)))
    .orderBy(desc(savedFilters.createdAt))
    .limit(50)
  return NextResponse.json(rows)
}

export async function POST(request: Request) {
  const allowed = await guard('view_all_tickets')
  if (!allowed.ok) return allowed.response
  const body = await request.json().catch(() => null)
  const name = typeof body?.name === 'string' ? body.name.trim().slice(0, 80) : ''
  const scope = typeof body?.scope === 'string' ? body.scope.trim().slice(0, 40) : 'tickets'
  const query = body?.query
  if (!name) return NextResponse.json({ error: 'Name this filter first.' }, { status: 400 })
  if (!query || typeof query !== 'object') return NextResponse.json({ error: 'The filter is empty.' }, { status: 400 })

  const [row] = await db.insert(savedFilters).values({ userId: allowed.user.id, name, scope, query }).returning()
  return NextResponse.json(row)
}

export async function DELETE(request: Request) {
  const allowed = await guard('view_all_tickets')
  if (!allowed.ok) return allowed.response
  const id = Number(new URL(request.url).searchParams.get('id') || 0)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid filter.' }, { status: 400 })
  await db.delete(savedFilters).where(and(eq(savedFilters.id, id), eq(savedFilters.userId, allowed.user.id)))
  return NextResponse.json({ ok: true })
}
