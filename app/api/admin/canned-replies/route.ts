import { NextResponse } from 'next/server'
import { asc } from 'drizzle-orm'
import { db } from '@/lib/db'
import { cannedReplies } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { DEFAULT_CANNED_REPLIES } from '@/lib/canned'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const allowed = await guard('manage_tickets')
  if (!allowed.ok) return allowed.response
  try {
    const rows = await db.select().from(cannedReplies).orderBy(asc(cannedReplies.sort), asc(cannedReplies.createdAt))
    return NextResponse.json(rows.length ? rows : DEFAULT_CANNED_REPLIES)
  } catch (error) {
    // Table may not exist until SQL section 15 is applied — serve defaults.
    logError('Canned replies unavailable, serving defaults:')
    return NextResponse.json(DEFAULT_CANNED_REPLIES)
  }
}

export async function POST(request: Request) {
  const allowed = await guard('manage_tickets')
  if (!allowed.ok) return allowed.response
  const { user } = allowed

  const body = await request.json().catch(() => null)
  const title = typeof body?.title === 'string' ? body.title.trim().slice(0, 120) : ''
  const text = typeof body?.body === 'string' ? body.body.trim().slice(0, 4000) : ''
  if (!title || !text) return NextResponse.json({ error: 'Give the template a title and a message.' }, { status: 400 })

  try {
    const [row] = await db.insert(cannedReplies).values({ title, body: text, createdBy: user.id }).returning()
    await audit({ actor: user, action: 'canned_reply.create', entity: 'canned_reply', entityId: row.id, detail: { title }, request })
    return NextResponse.json(row, { status: 201 })
  } catch (error) {
    logError('Canned reply create failed:')
    return NextResponse.json({ error: 'Could not save the template. Run SQL section 15, then try again.' }, { status: 500 })
  }
}
