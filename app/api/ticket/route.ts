import { NextResponse } from 'next/server'
import { sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { deliverableFiles, payments, paystackPayments, submissions } from '@/lib/db/schema'
import { asc, desc, eq } from 'drizzle-orm'
import { briefTitle, normTicket, TICKET_RE } from '@/lib/fields'
import { completionWindow, MAX_REVISIONS, parseFileLinks, scopeSummaryFor } from '@/components/intake/trust-terms'
import { consumeRateLimit } from '@/lib/rate-limit'
import { clientIp } from '@/lib/audit'
import { busyError } from '@/lib/api-errors'

export const runtime = 'nodejs'

const asIso = (value: unknown): string | null => {
  if (!value) return null
  const date = value instanceof Date ? value : new Date(String(value))
  return Number.isNaN(date.getTime()) ? null : date.toISOString()
}

// Public: status of a brief by ticket number. Returns no client contact details.
export async function GET(request: Request) {
  const lookupLimit = await consumeRateLimit(`ticket-lookup:${clientIp(request) || 'unknown'}`, 60, 60)
  if (!lookupLimit.allowed) return busyError('ticket.lookup')
  const raw = (new URL(request.url).searchParams.get('id') || '').match(TICKET_RE)
  if (!raw) return NextResponse.json({ error: 'Ticket numbers look like AC-2610-001.' }, { status: 400 })
  const ticketId = raw[0].toUpperCase()
  const [row] = await db
    .select({
      id: submissions.id,
      ticketId: submissions.ticketId,
      priceGhs: submissions.priceGhs,
      serviceType: submissions.serviceType,
      title: submissions.title,
      scope: submissions.scope,
      urgency: submissions.urgency,
      briefDetails: submissions.briefDetails,
      fileUrls: submissions.fileUrls,
      status: submissions.status,
      paidAt: submissions.paidAt,
      createdAt: submissions.createdAt,
      revisionCount: submissions.revisionCount,
      clientSignoffAt: submissions.clientSignoffAt,
      commissionStatus: submissions.commissionStatus,
      // No client contact fields are read in this public response.
      handoffNote: submissions.handoffNote,
      handoffAt: submissions.handoffAt,
      qaSignedOffAt: submissions.qaSignedOffAt,
    })
    .from(submissions)
    .where(sql`replace(upper(${submissions.ticketId}), '-', '') = ${normTicket(ticketId)}`)
    .limit(1)
  if (!row) return NextResponse.json({ found: false, ticketId })

  const status = row.paidAt ? 'Paid and completed' : row.status || 'Pending Quote'
  const delivered = Boolean(row.paidAt) || /delivered|complete|paid/i.test(row.status || '')
  const approved = row.status === 'Approved'
  // File links are exposed only after approval/delivery — never pre-delivery.
  const paymentRows = await db.select({ total: sql<number>`coalesce(sum(${payments.amountGhs}),0)` })
    .from(payments)
    .where(sql`${payments.submissionId} = ${row.id} and ${payments.status} = 'paid'`)
    .catch(() => [{ total: 0 }])
  const paidGhs = Number(paymentRows[0]?.total ?? 0)
  const [latestPayment] = await db.select({ status: paystackPayments.status })
    .from(paystackPayments).where(eq(paystackPayments.submissionId, row.id))
    .orderBy(desc(paystackPayments.createdAt)).limit(1).catch(() => [])
  const paymentStatus = latestPayment?.status || null
  const priceGhs = row.priceGhs != null ? Number(row.priceGhs) : null
  const deliverables = approved || delivered
    ? (await db.select({
        id: deliverableFiles.id, name: deliverableFiles.originalName, sizeBytes: deliverableFiles.sizeBytes,
        kind: deliverableFiles.kind, versionRound: deliverableFiles.versionRound, status: deliverableFiles.status,
      }).from(deliverableFiles)
        .where(eq(deliverableFiles.submissionId, row.id))
        .orderBy(asc(deliverableFiles.versionRound), asc(deliverableFiles.createdAt)))
        .filter((f) => f.status === 'approved')
        .map((f) => ({ id: f.id, name: f.name, sizeBytes: Number(f.sizeBytes || 0), kind: f.kind, versionRound: f.versionRound }))
    : []
  const revisionCount = Math.min(MAX_REVISIONS, Math.max(0, Number(row.revisionCount ?? 0)))
  const handoffNote = typeof row.handoffNote === 'string' ? row.handoffNote.trim().slice(0, 2000) || null : null

  return NextResponse.json({
    found: true,
    ticketId: row.ticketId,
    serviceType: row.serviceType,
    title: briefTitle(row),
    status,
    createdAt: row.createdAt,
    revisionCount,
    maxRevisions: MAX_REVISIONS,
    delivered,
    clientSignoffAt: asIso(row.clientSignoffAt),
    commissionStatus: row.commissionStatus === 'AVAILABLE' ? 'AVAILABLE' : 'PENDING',
    scope: row.scope ?? null,
    urgency: row.urgency ?? null,
    scopeSummary: scopeSummaryFor(row),
    fileUrls: delivered ? (row.fileUrls ?? null) : null,
    fileLinks: delivered ? parseFileLinks(row.fileUrls) : [],
    deliverables,
    priceGhs,
    paidGhs,
    remainingGhs: priceGhs != null ? Math.max(0, Math.round((priceGhs - paidGhs) * 100) / 100) : null,
    paymentStatus,
    completionWindow: completionWindow(row.urgency),
    handoffNote,
    handoffAt: asIso(row.handoffAt),
    qaSignedOffAt: asIso(row.qaSignedOffAt),
  })
}
