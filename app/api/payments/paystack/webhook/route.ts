import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { paystackPayments } from '@/lib/db/schema'
import { getPaystackKeys, recordRefundByReference, recordVerifiedPayment, verifyTransaction } from '@/lib/paystack'
import { verifyPaystackWebhook } from '@/lib/paystack-core'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Paystack webhook (session-exempt; registered in the Paystack dashboard).
 * Verifies the signature (current Paystack-Signature scheme with the whsec_
 * signing secret, falling back to legacy x-paystack-signature with the API
 * secret key), then re-verifies the transaction server-side before recording.
 * Idempotent: the same reference never records twice; retries are safe.
 */
export async function POST(request: Request) {
  const rawBody = Buffer.from(await request.arrayBuffer())
  const keys = await getPaystackKeys().catch(() => ({ secretKey: null, publicKey: null, webhookSecrets: [] as string[] }))
  const verified = verifyPaystackWebhook(rawBody, {
    signed: request.headers.get('paystack-signature'),
    legacy: request.headers.get('x-paystack-signature'),
  }, {
    secretKeys: keys.secretKey ? [keys.secretKey] : [],
    webhookSecrets: keys.webhookSecrets,
  })
  if (!verified) {
    console.error('Paystack webhook signature verification failed')
    return NextResponse.json({ error: 'Invalid signature' }, { status: 401 })
  }

  let event: { event?: string; data?: Record<string, unknown> }
  try {
    event = JSON.parse(rawBody.toString('utf8'))
  } catch {
    return NextResponse.json({ error: 'Malformed payload' }, { status: 400 })
  }
  const type = String(event.event || '')
  const data = (event.data || {}) as Record<string, unknown>
  const reference = typeof data.reference === 'string' ? data.reference : ''

  try {
    if (type === 'ping') return NextResponse.json({ ok: true })

    if (type === 'charge.success' && reference) {
      const verifiedTx = await verifyTransaction(reference)
      const result = await recordVerifiedPayment(reference, verifiedTx)
      if (!result.ok) console.error(`Paystack charge.success not recorded for ${reference}: ${result.error}`)
      return NextResponse.json({ ok: result.ok, alreadyRecorded: result.ok ? result.alreadyRecorded : undefined, reason: result.ok ? undefined : result.error })
    }

    if (type === 'charge.failed' && reference) {
      await db.update(paystackPayments)
        .set({ status: 'failed', updatedAt: new Date() })
        .where(eq(paystackPayments.reference, reference))
        .catch(() => null)
      return NextResponse.json({ ok: true })
    }

    if ((type === 'refund.processed' || type === 'refund.success') && data) {
      const tx = (data.transaction || {}) as Record<string, unknown>
      const ref = (typeof tx.reference === 'string' && tx.reference) || reference
      const amountMinor = Number(data.amount || 0)
      if (ref) {
        const result = await recordRefundByReference(ref, amountMinor / 100, null)
        if (!result.ok) console.error(`Paystack refund not recorded for ${ref}: ${result.error}`)
      }
      return NextResponse.json({ ok: true })
    }

    if (type === 'refund.failed') {
      console.error('Paystack refund failed event:', JSON.stringify(data).slice(0, 300))
      return NextResponse.json({ ok: true })
    }

    return NextResponse.json({ ok: true, ignored: type || 'unknown' })
  } catch (error) {
    console.error('Paystack webhook processing failed:', error)
    return NextResponse.json({ ok: false, error: 'processing_failed' }, { status: 500 })
  }
}
