import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { cannedReplies } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const allowed = await guard('manage_tickets')
  if (!allowed.ok) return allowed.response
  const { user } = allowed
  const id = Number((await context.params).id)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid template.' }, { status: 400 })

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })

  const updates: Partial<typeof cannedReplies.$inferInsert> = { updatedAt: new Date() }
  if (body.title !== undefined) {
    const title = typeof body.title === 'string' ? body.title.trim().slice(0, 120) : ''
    if (!title) return NextResponse.json({ error: 'Give the template a title.' }, { status: 400 })
    updates.title = title
  }
  if (body.body !== undefined) {
    const text = typeof body.body === 'string' ? body.body.trim().slice(0, 4000) : ''
    if (!text) return NextResponse.json({ error: 'The message cannot be empty.' }, { status: 400 })
    updates.body = text
  }
  if (body.isActive !== undefined) updates.isActive = body.isActive === true
  if (Object.keys(updates).length === 1) return NextResponse.json({ error: 'Nothing to save.' }, { status: 400 })

  try {
    const [row] = await db.update(cannedReplies).set(updates).where(eq(cannedReplies.id, id)).returning()
    if (!row) return NextResponse.json({ error: 'Template not found.' }, { status: 404 })
    await audit({ actor: user, action: 'canned_reply.update', entity: 'canned_reply', entityId: id, detail: { title: row.title }, request })
    return NextResponse.json(row)
  } catch (error) {
    logError('Canned reply update failed:')
    return NextResponse.json({ error: 'Could not update the template.' }, { status: 500 })
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const allowed = await guard('manage_tickets')
  if (!allowed.ok) return allowed.response
  const { user } = allowed
  const id = Number((await context.params).id)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid template.' }, { status: 400 })

  try {
    const [row] = await db.delete(cannedReplies).where(eq(cannedReplies.id, id)).returning()
    if (!row) return NextResponse.json({ error: 'Template not found.' }, { status: 404 })
    await audit({ actor: user, action: 'canned_reply.delete', entity: 'canned_reply', entityId: id, detail: { title: row.title }, request })
    return NextResponse.json({ ok: true })
  } catch (error) {
    logError('Canned reply delete failed:')
    return NextResponse.json({ error: 'Could not delete the template.' }, { status: 500 })
  }
}
