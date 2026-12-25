import { NextResponse } from 'next/server'
import { desc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { payments, submissions } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { recordTicketEvent } from '@/lib/ticket-events'
import { isPaymentMethod } from '@/lib/ticket-status'
import { actorKeyFor, runIdempotent } from '@/lib/idempotency'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const allowed = await guard('record_payments')
  if (!allowed.ok) return allowed.response
  const id = Number((await context.params).id)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid ticket.' }, { status: 400 })
  const rows = await db.select().from(payments).where(eq(payments.submissionId, id)).orderBy(desc(payments.createdAt))
  return NextResponse.json(rows)
}

async function handleRecordPayment(request: Request, context: { params: Promise<{ id: string }> }) {
  const allowed = await guard('record_payments')
  if (!allowed.ok) return allowed.response
  const { user } = allowed
  const id = Number((await context.params).id)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid ticket.' }, { status: 400 })

  const body = await request.json().catch(() => null)
  const paid = body?.paid !== false
  const method = body?.method
  if (paid && !isPaymentMethod(method)) return NextResponse.json({ error: 'Choose a payment method.' }, { status: 400 })

  const [ticket] = await db.select({ id: submissions.id, ticketId: submissions.ticketId, priceGhs: submissions.priceGhs, paidAt: submissions.paidAt }).from(submissions).where(eq(submissions.id, id)).limit(1)
  if (!ticket) return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 })

  try {
    if (paid) {
      const amount = Number(body?.amountGhs ?? ticket.priceGhs ?? 0)
      if (!Number.isFinite(amount) || amount <= 0) return NextResponse.json({ error: 'Enter a GHS amount greater than zero.' }, { status: 400 })
      const now = new Date()
      await db.transaction(async (tx) => {
        await tx.insert(payments).values({
          submissionId: id,
          amountGhs: amount.toFixed(2),
          method,
          status: 'paid',
          reference: typeof body?.reference === 'string' ? body.reference.trim().slice(0, 120) : null,
          note: typeof body?.note === 'string' ? body.note.trim().slice(0, 1000) : null,
          recordedBy: user.id,
          paidAt: now,
        })
        await tx.update(submissions).set({ paidAt: now, paymentMethod: method, status: 'Paid' }).where(eq(submissions.id, id))
      })
      await recordTicketEvent({ submissionId: id, actor: user, type: 'payment', toValue: `GHS ${amount.toFixed(2)} · ${method}` })
      await audit({ actor: user, action: 'payment.record', entity: 'submission', entityId: id, detail: { amount, method }, request })
    } else {
      await db.update(submissions).set({ paidAt: null, paymentMethod: null }).where(eq(submissions.id, id))
      await recordTicketEvent({ submissionId: id, actor: user, type: 'payment_reversed', fromValue: ticket.paidAt?.toISOString() ?? null })
      await audit({ actor: user, action: 'payment.reverse', entity: 'submission', entityId: id, request })
    }

    const rows = await db.select().from(payments).where(eq(payments.submissionId, id)).orderBy(desc(payments.createdAt))
    return NextResponse.json({ ok: true, payments: rows })
  } catch (error) {
    logError('Payment record failed:')
    return NextResponse.json({ error: 'Could not record the payment.' }, { status: 500 })
  }
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const payload = await request.clone().json().catch(() => null)
  const actorKey = await actorKeyFor(request, true)
  const id = Number((await context.params).id)
  return runIdempotent(request, {
    scope: `ticket.payments:${Number.isInteger(id) ? id : 'unknown'}`,
    actorKey,
    payload,
    execute: () => handleRecordPayment(request, context),
  })
}
