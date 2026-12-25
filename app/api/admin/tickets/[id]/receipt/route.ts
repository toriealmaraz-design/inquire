import { NextResponse } from 'next/server'
import { asc, desc, eq } from 'drizzle-orm'
import { createHash } from 'node:crypto'
import { db } from '@/lib/db'
import { payments, paymentReceipts, submissions } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { buildReceiptPdf } from '@/lib/pdf'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const allowed = await guard('record_payments')
  if (!allowed.ok) return allowed.response
  const { user } = allowed

  const id = Number((await context.params).id)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid ticket.' }, { status: 400 })

  const [ticket] = await db
    .select({
      id: submissions.id,
      ticketId: submissions.ticketId,
      category: submissions.category,
      serviceType: submissions.serviceType,
      clientContact: submissions.clientContact,
      priceGhs: submissions.priceGhs,
      paidAt: submissions.paidAt,
      paymentMethod: submissions.paymentMethod,
      refundStatus: submissions.refundStatus,
    })
    .from(submissions)
    .where(eq(submissions.id, id))
    .limit(1)

  if (!ticket) return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 })
  if (!ticket.paidAt || !(Number(ticket.priceGhs) > 0)) {
    return NextResponse.json({ error: 'Receipts are available once the ticket is marked paid.' }, { status: 409 })
  }
  if (ticket.refundStatus === 'refunded') {
    return NextResponse.json({ error: 'This ticket was refunded, so no receipt can be issued.' }, { status: 409 })
  }

  const contactKey = ticket.clientContact?.trim() ? ticket.clientContact.trim() : `unknown-${ticket.id}`
  const clientCode = `CL-${createHash('md5').update(contactKey).digest('hex').slice(0, 8).toUpperCase()}`

  // Group 1: one issued receipt per payment. The completing ledger payment
  // (the one that reaches the ticket price) owns the receipt; a repeat
  // download reuses the same record instead of issuing a new one.
  const ledgerRows = await db.select().from(payments)
    .where(eq(payments.submissionId, id)).orderBy(asc(payments.paidAt), asc(payments.id))
    .catch(() => [] as Array<typeof payments.$inferSelect>)
  const price = Number(ticket.priceGhs)
  let cumulative = 0
  let completing = ledgerRows.filter((r) => r.status === 'paid').at(-1) || null
  for (const r of ledgerRows) {
    if (r.status !== 'paid') continue
    cumulative += Number(r.amountGhs || 0)
    if (cumulative >= price - 0.005) { completing = r; break }
  }
  const receiptReference = completing?.reference || `manual-${ticket.ticketId}-${ticket.paidAt.toISOString()}`

  const pdf = buildReceiptPdf({
    businessName: 'Gemini Nexus',
    tagline: 'Academic & Technical Solutions',
    ticketId: ticket.ticketId,
    clientCode,
    service: ticket.serviceType,
    lane: ticket.category,
    amountGhs: Number(ticket.priceGhs),
    paymentMethod: ticket.paymentMethod,
    paidAt: ticket.paidAt.toISOString(),
  })

  const pdfSha256 = createHash('sha256').update(pdf).digest('hex')
  let receiptId: number | null = null
  try {
    const [inserted] = await db.insert(paymentReceipts).values({
      paymentId: completing?.id ?? null,
      submissionId: id,
      reference: receiptReference,
      pdfSha256,
      issuedBy: user.id,
    }).onConflictDoNothing().returning({ id: paymentReceipts.id })
    if (inserted) {
      receiptId = inserted.id
    } else {
      const [existing] = await db.select({ id: paymentReceipts.id }).from(paymentReceipts)
        .where(eq(paymentReceipts.submissionId, id)).orderBy(desc(paymentReceipts.id)).limit(1)
      receiptId = existing?.id ?? null
    }
  } catch (error) {
    // Pre-§26 deployments have no payment_receipts table; the PDF still
    // downloads exactly as before.
    logError('Receipt record failed:')
  }

  await audit({
    actor: user,
    action: 'receipt.download',
    entity: 'submission',
    entityId: id,
    detail: { ticketId: ticket.ticketId, amountGhs: Number(ticket.priceGhs), clientCode, receiptId, paymentId: completing?.id ?? null, reference: receiptReference },
    request,
  })

  return new Response(pdf, {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="gemini-nexus-receipt-${ticket.ticketId}.pdf"`,
      'Cache-Control': 'no-store',
    },
  })
}
