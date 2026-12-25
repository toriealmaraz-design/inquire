import { NextResponse } from 'next/server'
import { and, eq, inArray } from 'drizzle-orm'
import { db } from '@/lib/db'
import { deliverableFiles } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { createUploadTicket, StorageInputError } from '@/lib/storage/r2'
import { canAccessTicket, deliverableCaps, expectedFamily, loadTicketReviewFields, liveDeliverableBytes, UPLOADABLE_STATUSES } from '@/lib/deliverables'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Prepare a direct-to-storage deliverable upload. The server checks
 * capability + ticket scope + status + size/type caps first; the browser
 * then PUTs straight to storage (presigned R2 URL, or the Supabase
 * deliverables bucket) — never through a Vercel function.
 */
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
    return NextResponse.json({ error: `Deliverables cannot be uploaded while the ticket is “${ticket.status || 'Pending Quote'}”.` }, { status: 409 })
  }

  const body = await request.json().catch(() => null)
  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  const type = typeof body?.type === 'string' ? body.type.split(';')[0].trim().toLowerCase() : ''
  const size = Number(body?.size)
  const checksum = typeof body?.checksum === 'string' && /^[a-f0-9]{64}$/.test(body.checksum.trim().toLowerCase()) ? body.checksum.trim().toLowerCase() : null
  if (!name || name.length > 255) return NextResponse.json({ error: 'A file name is required.' }, { status: 400 })
  // Contact details must never ride along in file names (storage keys or manifests).
  const GH_PHONE_LIKE = /(?:\+233|00233|0)(?:20|23|24|25|26|27|50|53|54|55|56|57|59)\d{7}/g
  const safeOriginalName = GH_PHONE_LIKE.test(name)
    ? `deliverable${name.match(/\.[a-z0-9]{1,8}$/i)?.[0] || ''}`
    : name
  if (!Number.isFinite(size) || size <= 0) return NextResponse.json({ error: 'That file is empty.' }, { status: 400 })
  if (!expectedFamily(type, safeOriginalName)) {
    return NextResponse.json({ error: 'That file type is not allowed for deliverables. Use documents, spreadsheets, slides, images, ZIP archives or text files.' }, { status: 400 })
  }

  const { maxFileBytes, maxTicketBytes } = await deliverableCaps()
  if (size > maxFileBytes) {
    return NextResponse.json({ error: `Files must be ${Math.round(maxFileBytes / (1024 * 1024))} MB or smaller. Use a single ZIP for many files.` }, { status: 400 })
  }
  const used = await liveDeliverableBytes(id)
  if (used + size > maxTicketBytes) {
    return NextResponse.json({ error: `This ticket has reached its ${Math.round(maxTicketBytes / (1024 * 1024))} MB deliverables limit. Remove a draft or use an external link.` }, { status: 400 })
  }

  if (checksum) {
    const [dup] = await db.select({ id: deliverableFiles.id, originalName: deliverableFiles.originalName })
      .from(deliverableFiles)
      .where(and(
        eq(deliverableFiles.submissionId, id),
        eq(deliverableFiles.checksumSha256, checksum),
        inArray(deliverableFiles.status, ['draft', 'submitted', 'approved']),
      )).limit(1)
    if (dup) {
      return NextResponse.json({ error: `“${dup.originalName}” is already attached to this ticket (same checksum).`, duplicateOf: dup.id }, { status: 409 })
    }
  }

  let ticketResult
  try {
    ticketResult = await createUploadTicket(
      { name: safeOriginalName, type, size, scope: 'deliverables' },
      maxFileBytes,
    )
  } catch (error) {
    if (error instanceof StorageInputError) return NextResponse.json({ error: error.message }, { status: 400 })
    logError('Deliverable presign failed:')
    return NextResponse.json({ error: 'Could not prepare the upload.' }, { status: 500 })
  }

  const storageKey = ticketResult.mode === 'r2' ? ticketResult.key : `deliverables/${ticketResult.path}`
  const [row] = await db.insert(deliverableFiles).values({
    submissionId: id,
    uploadedBy: user.id,
    kind: 'file',
    originalName: safeOriginalName.slice(0, 255),
    sizeBytes: Math.round(size),
    contentType: type || null,
    storageKey,
    checksumSha256: checksum,
    versionRound: ticket.reviewRound,
    status: 'draft',
  }).returning({ id: deliverableFiles.id })

  await audit({ actor: user, action: 'deliverable.presign', entity: 'submission', entityId: id, detail: { fileId: row.id, name: safeOriginalName, size }, request })
  return NextResponse.json({ fileId: row.id, storageKey, ...ticketResult }, { headers: { 'Cache-Control': 'no-store' } })
}
