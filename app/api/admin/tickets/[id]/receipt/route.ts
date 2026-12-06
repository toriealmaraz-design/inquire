import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { createHash } from 'node:crypto'
import { db } from '@/lib/db'
import { submissions } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { buildReceiptPdf } from '@/lib/pdf'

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

  await audit({
    actor: user,
    action: 'receipt.download',
    entity: 'submission',
    entityId: id,
    detail: { ticketId: ticket.ticketId, amountGhs: Number(ticket.priceGhs), clientCode },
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
