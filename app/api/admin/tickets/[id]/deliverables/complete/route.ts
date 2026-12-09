import { NextResponse } from 'next/server'
import { apiError } from '@/lib/api-errors'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { deliverableFiles } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { recordTicketEvent } from '@/lib/ticket-events'
import { readStoredObjectHead, statStoredObject } from '@/lib/storage/r2'
import { deleteDeliverableKeys } from '@/lib/storage/cleanup'
import { can, principalOf } from '@/lib/authz'
import { canAccessTicket, loadTicketReviewFields, verifyFileContent } from '@/lib/deliverables'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Finalize a presigned upload: verify the object actually landed, its size
 * matches, and its content (magic bytes) matches the declared type.
 * Mismatches are deleted from storage and marked rejected.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const allowed = await guard('update_assigned_ticket')
  if (!allowed.ok) return allowed.response
  const { user, principal } = allowed
  const id = Number((await context.params).id)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid ticket.' }, { status: 400 })
  const body = await request.json().catch(() => null)
  const fileId = Number(body?.fileId)
  if (!Number.isInteger(fileId) || fileId < 1) return NextResponse.json({ error: 'Missing file id.' }, { status: 400 })

  const ticket = await loadTicketReviewFields(id)
  if (!ticket) return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 })
  if (!canAccessTicket(user, ticket) || (principal === 'specialist' && ticket.assignedTo !== user.id)) {
    return NextResponse.json({ error: 'This ticket is not assigned to you.' }, { status: 403 })
  }

  const [file] = await db.select().from(deliverableFiles).where(eq(deliverableFiles.id, fileId)).limit(1)
  if (!file || file.submissionId !== id || file.kind !== 'file' || !file.storageKey) {
    return NextResponse.json({ error: 'File not found.' }, { status: 404 })
  }
  if (file.uploadedBy !== user.id && !can(user.role, 'manage_tickets')) {
    return NextResponse.json({ error: 'Only the uploader or an admin can finalize this file.' }, { status: 403 })
  }
  if (file.status !== 'draft') {
    return NextResponse.json({ error: 'This file has already been finalized.' }, { status: 409 })
  }

  const reject = async (message: string) => {
    await deleteDeliverableKeys([file.storageKey!]).catch(() => null)
    await db.update(deliverableFiles)
      .set({ status: 'rejected', storageKey: null, updatedAt: new Date() })
      .where(eq(deliverableFiles.id, fileId))
    await audit({ actor: user, action: 'deliverable.rejected', entity: 'submission', entityId: id, detail: { fileId, name: file.originalName, reason: message }, request })
    return NextResponse.json({ error: message }, { status: 400 })
  }

  let stat: { size: number; contentType: string | null }
  let head: Uint8Array
  try {
    stat = await statStoredObject(file.storageKey)
    head = await readStoredObjectHead(file.storageKey, 512)
  } catch (error) {
    const msg = error instanceof Error ? error.message : ''
    if (/not found|NoSuchKey|404/i.test(msg)) {
      return NextResponse.json({ error: 'The upload did not arrive. Please retry the upload.' }, { status: 400 })
    }
    logError('Deliverable verify failed:')
    return apiError(500, 'Could not verify the uploaded file. Please upload it again.', { label: 'deliverable.complete', cause: error })
  }
  if (stat.size !== Number(file.sizeBytes)) {
    return reject('Uploaded file size does not match. Please upload it again.')
  }
  if (!verifyFileContent(head, file.contentType || '', file.originalName)) {
    return reject('The file content does not match its type. It was removed — please upload the correct file.')
  }

  await db.update(deliverableFiles)
    .set({ status: 'draft', sizeBytes: stat.size, contentType: stat.contentType || file.contentType, updatedAt: new Date() })
    .where(eq(deliverableFiles.id, fileId))
  await recordTicketEvent({ submissionId: id, actor: user, type: 'deliverable_uploaded', toValue: file.originalName, detail: `v${file.versionRound}` })
  await audit({ actor: user, action: 'deliverable.upload', entity: 'submission', entityId: id, detail: { fileId, name: file.originalName, size: stat.size, checksum: file.checksumSha256 }, request })
  return NextResponse.json({ ok: true, fileId, verified: true })
}
