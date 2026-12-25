import { NextResponse } from 'next/server'
import { apiError } from '@/lib/api-errors'
import { desc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { paystackPayments, submissions } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { createRefund, getPaystackKeys, initializeForTicket, listTransactions, recordRefundByReference, recordVerifiedPayment, verifyTransaction } from '@/lib/paystack'
import { toMinorUnits } from '@/lib/paystack-core'
import { actorKeyFor, runIdempotent } from '@/lib/idempotency'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Mismatch = { reference: string; ticketRef: string; issue: string }

/** Admin payment list + reconciliation against Paystack's recent transactions. */
export async function GET() {
  const allowed = await guard('record_payments')
  if (!allowed.ok) return allowed.response

  const rows = await db.select({
    id: paystackPayments.id, reference: paystackPayments.reference, status: paystackPayments.status,
    amountGhs: paystackPayments.amountGhs, expectedGhs: paystackPayments.expectedGhs, currency: paystackPayments.currency,
    channel: paystackPayments.channel, feesGhs: paystackPayments.feesGhs, paidAt: paystackPayments.paidAt,
    linkExpiresAt: paystackPayments.linkExpiresAt, createdAt: paystackPayments.createdAt,
    ticketRef: submissions.ticketId, ticketStatus: submissions.status, priceGhs: submissions.priceGhs,
  }).from(paystackPayments)
    .innerJoin(submissions, eq(submissions.id, paystackPayments.submissionId))
    .orderBy(desc(paystackPayments.createdAt))
    .limit(100)

  const mismatches: Mismatch[] = []
  for (const r of rows) {
    if (Number(r.amountGhs) !== Number(r.expectedGhs)) {
      mismatches.push({ reference: r.reference, ticketRef: r.ticketRef, issue: 'amount differs from the amount requested' })
    }
  }

  let liveChecked = false
  const { secretKey } = await getPaystackKeys().catch(() => ({ secretKey: null }))
  if (secretKey) {
    try {
      const live = await listTransactions(50)
      liveChecked = true
      const liveRefs = new Map(live.map((t) => [t.reference, t]))
      const dbPaidRefs = new Set(rows.filter((r) => r.status === 'paid').map((r) => r.reference))
      for (const r of rows) {
        if (r.status === 'paid' && !liveRefs.has(r.reference)) {
          mismatches.push({ reference: r.reference, ticketRef: r.ticketRef, issue: 'paid in ledger but not in recent Paystack transactions' })
        }
      }
      for (const t of live) {
        if (t.status === 'success' && t.currency === 'GHS' && !dbPaidRefs.has(t.reference)) {
          mismatches.push({ reference: t.reference, ticketRef: '', issue: 'successful at Paystack but not recorded as paid' })
        }
      }
    } catch (error) {
      logError('Paystack reconciliation fetch failed:')
    }
  }

  return NextResponse.json({
    payments: rows.map((r) => ({ ...r, amountGhs: Number(r.amountGhs), expectedGhs: Number(r.expectedGhs), feesGhs: r.feesGhs != null ? Number(r.feesGhs) : null, priceGhs: r.priceGhs != null ? Number(r.priceGhs) : null })),
    reconciliation: { liveChecked, mismatchCount: mismatches.length, mismatches: mismatches.slice(0, 50) },
  })
}

/** Admin actions: resend payment link, refund via Paystack, retry verification. */
async function handleAdminPaymentAction(request: Request) {
  const allowed = await guard('record_payments')
  if (!allowed.ok) return allowed.response
  const { user } = allowed
  const body = await request.json().catch(() => null)
  const action = body?.action
  const paymentId = Number(body?.paymentId)
  if (!Number.isInteger(paymentId) || paymentId < 1) return NextResponse.json({ error: 'Choose a payment.' }, { status: 400 })

  const [row] = await db.select({
    id: paystackPayments.id, reference: paystackPayments.reference, status: paystackPayments.status,
    amountGhs: paystackPayments.amountGhs, submissionId: paystackPayments.submissionId,
    ticketRef: submissions.ticketId, priceGhs: submissions.priceGhs,
  }).from(paystackPayments)
    .innerJoin(submissions, eq(submissions.id, paystackPayments.submissionId))
    .where(eq(paystackPayments.id, paymentId)).limit(1)
  if (!row) return NextResponse.json({ error: 'Payment not found.' }, { status: 404 })

  if (action === 'resend') {
    const result = await initializeForTicket({
      ticketRef: row.ticketRef,
      origin: new URL(request.url).origin,
      adminBypass: true,
    })
    if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
    await audit({ actor: user, action: 'payment.resend_link', entity: 'submission', entityId: row.submissionId, detail: { reference: result.reference, amountGhs: result.amountGhs }, request })
    return NextResponse.json({ ok: true, authorizationUrl: result.authorizationUrl, reference: result.reference, amountGhs: result.amountGhs, expiresAt: result.expiresAt })
  }

  if (action === 'verify') {
    try {
      const verified = await verifyTransaction(row.reference)
      const result = await recordVerifiedPayment(row.reference, verified)
      await audit({ actor: user, action: 'payment.verify_retry', entity: 'submission', entityId: row.submissionId, detail: { reference: row.reference, ok: result.ok, reason: result.ok ? 'recorded' : result.error }, request })
      if (!result.ok) return NextResponse.json({ error: `Verification did not record a payment (${result.error}).`, code: result.error }, { status: 400 })
      return NextResponse.json({ ok: true, alreadyRecorded: result.alreadyRecorded })
    } catch (error) {
      logError('Paystack verify retry failed:')
      return apiError(502, 'Verification failed. Please try again in a moment.', { label: 'payments.verify', cause: error })
    }
  }

  if (action === 'refund') {
    if (row.status !== 'paid') return NextResponse.json({ error: 'Only a paid payment can be refunded here.' }, { status: 409 })
    const amountGhs = body?.amountGhs != null ? Number(body.amountGhs) : Number(row.amountGhs)
    if (!Number.isFinite(amountGhs) || amountGhs <= 0) return NextResponse.json({ error: 'Enter a refund amount greater than zero.' }, { status: 400 })
    try {
      await createRefund(row.reference, toMinorUnits(amountGhs))
    } catch (error) {
      logError('Paystack refund failed:')
      return apiError(502, 'The refund could not be started at Paystack. Please try again in a moment.', { label: 'payments.refund', cause: error })
    }
    const result = await recordRefundByReference(row.reference, amountGhs, user.id)
    if (!result.ok) return NextResponse.json({ error: `Refund started at Paystack but could not be recorded (${result.error}).` }, { status: 500 })
    await audit({ actor: user, action: 'payment.refund', entity: 'submission', entityId: row.submissionId, detail: { reference: row.reference, amountGhs }, request })
    return NextResponse.json({ ok: true })
  }

  return NextResponse.json({ error: 'Choose an action: resend, verify or refund.' }, { status: 400 })
}

export async function POST(request: Request) {
  const payload = await request.clone().json().catch(() => null) as { action?: unknown; paymentId?: unknown } | null
  // Refunds move money at Paystack: replay the stored response for a repeat
  // key instead of calling Paystack a second time. Resend is already safe
  // (one pending reference per ticket) and verify is read-and-record.
  if (payload?.action !== 'refund') return handleAdminPaymentAction(request)
  const actorKey = await actorKeyFor(request, true)
  return runIdempotent(request, {
    scope: `payments.refund:${String(payload.paymentId || '')}`,
    actorKey,
    payload,
    execute: () => handleAdminPaymentAction(request),
  })
}
