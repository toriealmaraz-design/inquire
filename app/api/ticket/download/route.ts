import { NextResponse } from 'next/server'
import { apiError } from '@/lib/api-errors'
import { and, eq, inArray, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { deliverableFiles, submissions } from '@/lib/db/schema'
import { normTicket, TICKET_RE } from '@/lib/fields'
import { consumeRateLimit } from '@/lib/rate-limit'
import { createDownloadUrl } from '@/lib/storage/r2'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Same normalisation as client sign-off: phone formats and emails compare without exposure. */
function contactKey(value: unknown): string {
  if (typeof value !== 'string') return ''
  const text = value.trim().toLowerCase()
  if (!text) return ''
  if (text.includes('@')) return text.replace(/\s+/g, '')
  const digits = text.replace(/\D/g, '')
  if (digits.length < 9) return ''
  return digits.replace(/^(?:00)?233/, '0').replace(/^0/, '').slice(-9)
}

/**
 * Client deliverable download: ticket number + the contact from the brief.
 * Only approved files on Approved/Delivered tickets, via a 15-minute signed
 * URL generated on demand. Rate-limited per ticket and IP; storage paths
 * are never exposed.
 */
async function handlePost(request: Request) {
  const body = await request.json().catch(() => null)
  const match = (typeof body?.ticketId === 'string' ? body.ticketId : '').match(TICKET_RE)
  if (!match) return NextResponse.json({ error: 'Ticket numbers look like AC-2610-001.' }, { status: 400 })
  const ticketId = match[0].toUpperCase()
  const contact = contactKey(body?.contact)
  if (!contact) return NextResponse.json({ error: 'Enter the phone number or email used for this ticket.' }, { status: 400 })
  const fileId = Number(body?.fileId)
  if (!Number.isInteger(fileId) || fileId < 1) return NextResponse.json({ error: 'Choose a file to download.' }, { status: 400 })

  const ip = (request.headers.get('x-forwarded-for') || '').split(',')[0].trim() || 'unknown'
  const rate = await consumeRateLimit(`deliverable-dl:${ticketId}:${ip}`, 10, 3600)
  if (!rate.allowed) return NextResponse.json({ error: 'Too many download attempts. Please wait a little and try again.' }, { status: 429 })

  const [ticket] = await db.select({
    id: submissions.id,
    clientContact: submissions.clientContact,
    status: submissions.status,
    paidAt: submissions.paidAt,
    qaChecklist: submissions.qaChecklist,
    qaSignedOffAt: submissions.qaSignedOffAt,
  }).from(submissions)
    .where(sql`replace(upper(${submissions.ticketId}), '-', '') = ${normTicket(ticketId)}`)
    .limit(1)
  if (!ticket) return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 })

  const approved = ticket.status === 'Approved'
  const delivered = Boolean(ticket.paidAt) || /delivered|complete|paid/i.test(ticket.status || '')
  if (!approved && !delivered) {
    return NextResponse.json({ error: 'Files are not available for download yet.' }, { status: 409 })
  }
  if (ticket.qaChecklist && !ticket.qaSignedOffAt) {
    return NextResponse.json({ error: 'Internal quality assurance is not signed off for this ticket yet.' }, { status: 409 })
  }
  if (contactKey(ticket.clientContact) !== contact) {
    return NextResponse.json({ error: 'That contact does not match this ticket.' }, { status: 403 })
  }

  const [file] = await db.select().from(deliverableFiles)
    .where(and(eq(deliverableFiles.id, fileId), eq(deliverableFiles.submissionId, ticket.id)))
    .limit(1)
  if (!file || file.status !== 'approved') {
    return NextResponse.json({ error: 'That file is not available for download.' }, { status: 404 })
  }
  if (file.kind === 'external_link') {
    return NextResponse.json({ url: file.externalUrl, external: true, name: file.originalName })
  }
  if (!file.storageKey) return NextResponse.json({ error: 'That file is no longer available.' }, { status: 404 })
  try {
    const url = await createDownloadUrl(file.storageKey, 900)
    return NextResponse.json({ url, expiresIn: 900, name: file.originalName })
  } catch (error) {
    logError('Client deliverable download failed:')
    return apiError(500, 'Could not create a download link. Please try again.', { label: 'ticket.download', cause: error })
  }
}

export async function POST(request: Request) {
  try {
    return await handlePost(request)
  } catch (error) {
    logError('Client deliverable download failed:')
    return NextResponse.json({ error: 'Could not process that download.' }, { status: 500 })
  }
}
