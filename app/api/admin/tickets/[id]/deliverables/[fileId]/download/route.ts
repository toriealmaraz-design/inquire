import { NextResponse } from 'next/server'
import { apiError } from '@/lib/api-errors'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { deliverableFiles } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { createDownloadUrl } from '@/lib/storage/r2'
import { canAccessTicket, loadTicketReviewFields } from '@/lib/deliverables'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Staff download: short-lived signed URL (15 min), every use audit-logged. */
export async function GET(request: Request, context: { params: Promise<{ id: string; fileId: string }> }) {
  const allowed = await guard('view_assigned_tickets')
  if (!allowed.ok) return allowed.response
  const { user, principal } = allowed
  const params = await context.params
  const id = Number(params.id)
  const fileId = Number(params.fileId)
  if (!Number.isInteger(id) || id < 1 || !Number.isInteger(fileId) || fileId < 1) {
    return NextResponse.json({ error: 'Invalid file.' }, { status: 400 })
  }
  const ticket = await loadTicketReviewFields(id)
  if (!ticket) return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 })
  if (!canAccessTicket(user, ticket) || (principal === 'specialist' && ticket.assignedTo !== user.id)) {
    return NextResponse.json({ error: 'This ticket is not assigned to you.' }, { status: 403 })
  }
  const [file] = await db.select().from(deliverableFiles).where(eq(deliverableFiles.id, fileId)).limit(1)
  if (!file || file.submissionId !== id || ['deleted', 'expired', 'rejected'].includes(file.status)) {
    return NextResponse.json({ error: 'File not found.' }, { status: 404 })
  }

  await audit({ actor: user, action: 'deliverable.download', entity: 'submission', entityId: id, detail: { fileId, name: file.originalName, kind: file.kind }, request })

  if (file.kind === 'external_link') {
    return NextResponse.json({ url: file.externalUrl, external: true })
  }
  if (!file.storageKey) return NextResponse.json({ error: 'File is no longer available.' }, { status: 404 })
  try {
    const url = await createDownloadUrl(file.storageKey, 900)
    return NextResponse.json({ url, expiresIn: 900 })
  } catch (error) {
    logError('Deliverable download failed:')
    return apiError(500, 'Could not create a download link. Please try again.', { label: 'deliverable.download', cause: error })
  }
}
