import { NextResponse } from 'next/server'
import { desc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { chatContactFlags, submissions, ticketNotes, users } from '@/lib/db/schema'
import { detectContacts, maskContacts, maskedExcerpt } from '@/lib/chat-guard'
import { can } from '@/lib/authz'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { recordTicketEvent } from '@/lib/ticket-events'
import { actorKeyFor, runIdempotent } from '@/lib/idempotency'

export const runtime = 'nodejs'

async function handleCreateNote(request: Request, context: { params: Promise<{ id: string }> }) {
  const allowed = await guard('update_assigned_ticket')
  if (!allowed.ok) return allowed.response
  const { user, principal } = allowed
  if (!can(user.role, 'manage_tickets')) return NextResponse.json({ error: 'Internal notes are admin-only.' }, { status: 403 })
  const id = Number((await context.params).id)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid ticket.' }, { status: 400 })

  const body = await request.json().catch(() => null)
  const note = typeof body?.body === 'string' ? body.body.trim().slice(0, 4000) : ''
  if (!note) return NextResponse.json({ error: 'Write a note first.' }, { status: 400 })

  const [ticket] = await db.select({ id: submissions.id, assignedTo: submissions.assignedTo }).from(submissions).where(eq(submissions.id, id)).limit(1)
  if (!ticket) return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 })
  if (principal === 'specialist' && ticket.assignedTo !== user.id) {
    return NextResponse.json({ error: 'This ticket is not assigned to you.' }, { status: 403 })
  }

  // Contact guard (internal direction): mask + flag, never store raw contact details in notes.
  const hits = detectContacts(note)
  const storedBody = hits.length ? maskContacts(note, hits) : note
  const [row] = await db.insert(ticketNotes).values({ submissionId: id, authorId: user.id, body: storedBody }).returning()
  if (hits.length) {
    await db.insert(chatContactFlags).values(hits.map((h) => ({
      messageId: null, conversationId: null, direction: 'internal', kind: h.kind,
      actorId: user.id, maskedExcerpt: maskedExcerpt(h), blocked: false,
    })))
  }
  await recordTicketEvent({ submissionId: id, actor: user, type: 'note', detail: storedBody.slice(0, 200) })
  await audit({ actor: user, action: 'ticket.note', entity: 'submission', entityId: id, request })

  return NextResponse.json({ ok: true, note: { ...row, authorName: user.name } })
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const payload = await request.clone().json().catch(() => null)
  const actorKey = await actorKeyFor(request, true)
  const id = Number((await context.params).id)
  return runIdempotent(request, {
    scope: `ticket.notes:${Number.isInteger(id) ? id : 'unknown'}`,
    actorKey,
    payload,
    execute: () => handleCreateNote(request, context),
  })
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const allowed = await guard('view_all_tickets')
  if (!allowed.ok) return allowed.response
  if (allowed.principal === 'specialist') return NextResponse.json({ error: 'Internal notes are admin-only.' }, { status: 403 })
  const id = Number((await context.params).id)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid ticket.' }, { status: 400 })

  const rows = await db
    .select({ id: ticketNotes.id, body: ticketNotes.body, createdAt: ticketNotes.createdAt, authorName: users.name })
    .from(ticketNotes)
    .leftJoin(users, eq(ticketNotes.authorId, users.id))
    .where(eq(ticketNotes.submissionId, id))
    .orderBy(desc(ticketNotes.createdAt))
  return NextResponse.json(rows)
}
