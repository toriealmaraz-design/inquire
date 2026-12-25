import { NextResponse } from 'next/server'
import { asc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { deliverableFiles } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { can } from '@/lib/authz'
import { deleteDeliverableKeys } from '@/lib/storage/cleanup'
import { canAccessTicket, loadTicketReviewFields } from '@/lib/deliverables'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function serialize(file: typeof deliverableFiles.$inferSelect) {
  return {
    id: file.id,
    kind: file.kind,
    originalName: file.originalName,
    sizeBytes: Number(file.sizeBytes || 0),
    contentType: file.contentType,
    checksumSha256: file.checksumSha256,
    checksumNote: file.checksumNote,
    versionRound: file.versionRound,
    status: file.status,
    deleteAfter: file.deleteAfter,
    externalUrl: file.kind === 'external_link' ? file.externalUrl : null,
    linkVerifiedAt: file.linkVerifiedAt,
    uploadedBy: file.uploadedBy,
    createdAt: file.createdAt,
  }
}

/** Staff file list for a ticket (assigned specialist or admin/owner; agents have no access). */
export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const allowed = await guard('view_assigned_tickets')
  if (!allowed.ok) return allowed.response
  const { user, principal } = allowed
  const id = Number((await context.params).id)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid ticket.' }, { status: 400 })
  const ticket = await loadTicketReviewFields(id)
  if (!ticket) return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 })
  if (!canAccessTicket(user, ticket) || (principal === 'specialist' && ticket.assignedTo !== user.id)) {
    return NextResponse.json({ error: 'This ticket is not assigned to you.' }, { status: 403 })
  }
  const rows = await db.select().from(deliverableFiles)
    .where(eq(deliverableFiles.submissionId, id))
    .orderBy(asc(deliverableFiles.versionRound), asc(deliverableFiles.createdAt))
  return NextResponse.json({
    files: rows.filter((r) => r.status !== 'deleted').map(serialize),
    review: {
      status: ticket.status,
      submittedBy: ticket.submittedBy,
      reviewRound: ticket.reviewRound,
    },
  })
}

/** Remove a draft deliverable (uploader or managing admin). Object is deleted; row kept as deleted for the trail. */
export async function DELETE(request: Request, context: { params: Promise<{ id: string }> }) {
  const allowed = await guard('update_assigned_ticket')
  if (!allowed.ok) return allowed.response
  const { user } = allowed
  const id = Number((await context.params).id)
  const fileId = Number(new URL(request.url).searchParams.get('fileId') || 0)
  if (!Number.isInteger(id) || id < 1 || !Number.isInteger(fileId) || fileId < 1) {
    return NextResponse.json({ error: 'Invalid file.' }, { status: 400 })
  }
  const [file] = await db.select().from(deliverableFiles).where(eq(deliverableFiles.id, fileId)).limit(1)
  if (!file || file.submissionId !== id) return NextResponse.json({ error: 'File not found.' }, { status: 404 })
  if (file.uploadedBy !== user.id && !can(user.role, 'manage_tickets')) {
    return NextResponse.json({ error: 'Only the uploader or an admin can remove this file.' }, { status: 403 })
  }
  if (file.status !== 'draft') {
    return NextResponse.json({ error: 'Only draft files can be removed here.' }, { status: 409 })
  }
  if (file.kind === 'file' && file.storageKey) await deleteDeliverableKeys([file.storageKey]).catch(() => null)
  await db.update(deliverableFiles)
    .set({ status: 'deleted', storageKey: null, updatedAt: new Date() })
    .where(eq(deliverableFiles.id, fileId))
  await audit({ actor: user, action: 'deliverable.remove', entity: 'submission', entityId: id, detail: { fileId, name: file.originalName }, request })
  return NextResponse.json({ ok: true })
}
