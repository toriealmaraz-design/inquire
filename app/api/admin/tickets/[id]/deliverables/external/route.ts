import { NextResponse } from 'next/server'
import { db } from '@/lib/db'
import { deliverableFiles } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { recordTicketEvent } from '@/lib/ticket-events'
import { canAccessTicket, loadTicketReviewFields, stripContactInfo, UPLOADABLE_STATUSES } from '@/lib/deliverables'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Add an external link (Drive/Dropbox etc.) as a deliverable. An admin must confirm it opens before approval. */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const allowed = await guard('update_assigned_ticket')
  if (!allowed.ok) return allowed.response
  const { user, principal } = allowed
  const id = Number((await context.params).id)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid ticket.' }, { status: 400 })

  const ticket = await loadTicketReviewFields(id)
  if (!ticket) return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 })
  if (!canAccessTicket(user, ticket) || (principal === 'specialist' && ticket.assignedTo !== user.id)) {
    return NextResponse.json({ error: 'This ticket is not assigned to you.' }, { status: 403 })
  }
  if (!UPLOADABLE_STATUSES.includes(ticket.status as (typeof UPLOADABLE_STATUSES)[number])) {
    return NextResponse.json({ error: `Deliverables cannot be added while the ticket is “${ticket.status || 'Pending Quote'}”.` }, { status: 409 })
  }

  const body = await request.json().catch(() => null)
  const rawUrl = typeof body?.url === 'string' ? body.url.trim() : ''
  let parsed: URL
  try {
    parsed = new URL(rawUrl)
  } catch {
    return NextResponse.json({ error: 'Paste a full https:// link.' }, { status: 400 })
  }
  if (parsed.protocol !== 'https:' || !parsed.hostname || parsed.hostname === 'localhost') {
    return NextResponse.json({ error: 'External links must be https:// links.' }, { status: 400 })
  }
  const checksumNoteRaw = typeof body?.checksumNote === 'string' ? body.checksumNote.trim().slice(0, 300) : ''
  const checksumNote = checksumNoteRaw ? stripContactInfo(checksumNoteRaw).text : ''
  const originalName = typeof body?.name === 'string' && body.name.trim()
    ? body.name.trim().slice(0, 255)
    : `External link (${parsed.hostname})`

  const [row] = await db.insert(deliverableFiles).values({
    submissionId: id,
    uploadedBy: user.id,
    kind: 'external_link',
    originalName,
    sizeBytes: 0,
    externalUrl: parsed.toString(),
    checksumNote: checksumNote || null,
    versionRound: ticket.reviewRound,
    status: 'draft',
  }).returning({ id: deliverableFiles.id })

  await recordTicketEvent({ submissionId: id, actor: user, type: 'deliverable_uploaded', toValue: originalName, detail: `v${ticket.reviewRound} (external link)` })
  await audit({ actor: user, action: 'deliverable.external_link', entity: 'submission', entityId: id, detail: { fileId: row.id, host: parsed.hostname }, request })
  return NextResponse.json({ ok: true, fileId: row.id }, { status: 201 })
}
