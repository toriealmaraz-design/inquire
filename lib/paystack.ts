import { and, desc, eq, inArray, lt, ne, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { agentSecrets, auditLogs, payments, paystackPayments, submissions, ticketEvents } from '@/lib/db/schema'
import { encryptSecret, decryptSecret, vaultUnlocked } from '@/lib/ai/crypto'
import { contactKey } from '@/lib/phone'
import { loadOperationsConfig } from '@/lib/operations'
import { computeChargeAmount, fromMinorUnits, generateReference, roundGhs } from '@/lib/paystack-core'
import { sendEmail } from '@/lib/email'

/**
 * Paystack server integration (Stage P). Keys resolve env-first, then the
 * encrypted vault (agent_secrets, owner-entered in Settings → Payments):
 *  - PAYSTACK_SECRET_KEY / vault 'paystack_secret_key' (sk_…)
 *  - PAYSTACK_WEBHOOK_SECRET / vault 'paystack_webhook_secret' (whsec_…)
 *  - NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY / vault 'paystack_public_key' (pk_…, optional)
 * Card/Mobile Money details are never requested or stored — only the
 * reference, amounts, channel label and fees from Paystack's responses.
 */
const API_BASE = 'https://api.paystack.co'
const LINK_TTL_MS = 24 * 60 * 60 * 1000

export class PaystackError extends Error {
  status?: number
  constructor(message: string, status?: number) {
    super(message)
    this.status = status
  }
}

type VaultKind = 'paystack_secret_key' | 'paystack_public_key' | 'paystack_webhook_secret'
const last4Of = (v: string) => v.slice(-4)

async function readVaultKey(kind: VaultKind): Promise<{ value: string | null; encrypted: boolean; last4: string | null; needsReentry: boolean }> {
  try {
    const [row] = await db.select({ value: agentSecrets.value }).from(agentSecrets).where(eq(agentSecrets.key, kind)).limit(1)
    if (!row?.value) return { value: null, encrypted: false, last4: null, needsReentry: false }
    try {
      const parsed = JSON.parse(row.value) as { enc?: string; last4?: string }
      if (typeof parsed.enc === 'string') {
        const plain = decryptSecret(parsed.enc)
        return { value: plain, encrypted: true, last4: parsed.last4 || null, needsReentry: plain === null }
      }
    } catch { /* fall through */ }
    return { value: row.value, encrypted: false, last4: row.value.slice(-4), needsReentry: false }
  } catch {
    return { value: null, encrypted: false, last4: null, needsReentry: false }
  }
}

export type PaystackKeyStatus = {
  secret: { configured: boolean; source: 'env' | 'vault' | null; last4: string | null; needsReentry: boolean }
  publicKey: { configured: boolean; source: 'env' | 'vault' | null; last4: string | null; needsReentry: boolean }
  webhook: { configured: boolean; source: 'env' | 'vault' | null; last4: string | null; needsReentry: boolean }
  vaultUnlocked: boolean
}

export async function paystackKeyStatus(): Promise<PaystackKeyStatus> {
  const envSecret = (process.env.PAYSTACK_SECRET_KEY || '').trim()
  const envPublic = (process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY || '').trim()
  const envWebhook = (process.env.PAYSTACK_WEBHOOK_SECRET || '').trim()
  const [vaultSecret, vaultPublic, vaultWebhook] = await Promise.all([
    readVaultKey('paystack_secret_key'),
    readVaultKey('paystack_public_key'),
    readVaultKey('paystack_webhook_secret'),
  ])
  const pick = (envVal: string, vault: Awaited<ReturnType<typeof readVaultKey>>) => envVal
    ? { configured: true, source: 'env' as const, last4: last4Of(envVal), needsReentry: false }
    : { configured: !!vault.value, source: vault.value ? 'vault' as const : null, last4: vault.last4, needsReentry: vault.needsReentry }
  return {
    secret: pick(envSecret, vaultSecret),
    publicKey: pick(envPublic, vaultPublic),
    webhook: pick(envWebhook, vaultWebhook),
    vaultUnlocked: vaultUnlocked(),
  }
}

export async function getPaystackKeys(): Promise<{ secretKey: string | null; publicKey: string | null; webhookSecrets: string[] }> {
  const envSecret = (process.env.PAYSTACK_SECRET_KEY || '').trim()
  const envPublic = (process.env.NEXT_PUBLIC_PAYSTACK_PUBLIC_KEY || '').trim()
  const envWebhook = (process.env.PAYSTACK_WEBHOOK_SECRET || '').trim()
  const [vaultSecret, vaultPublic, vaultWebhook] = await Promise.all([
    readVaultKey('paystack_secret_key'),
    readVaultKey('paystack_public_key'),
    readVaultKey('paystack_webhook_secret'),
  ])
  const webhookSecrets = [envWebhook, vaultWebhook.value || ''].filter(Boolean)
  return {
    secretKey: envSecret || vaultSecret.value,
    publicKey: envPublic || vaultPublic.value,
    webhookSecrets: [...new Set(webhookSecrets)],
  }
}

export async function savePaystackKey(kind: VaultKind, value: string): Promise<{ ok: true; last4: string } | { ok: false; reason: 'invalid' | 'vault_locked' | 'db_error' }> {
  const clean = (value || '').trim()
  if (clean.length < 10 || clean.length > 500 || /\s/.test(clean)) return { ok: false, reason: 'invalid' }
  const enc = encryptSecret(clean)
  if (!enc) return { ok: false, reason: 'vault_locked' }
  try {
    const stored = JSON.stringify({ enc, last4: last4Of(clean) })
    await db.insert(agentSecrets).values({ key: kind, value: stored, updatedAt: new Date() })
      .onConflictDoUpdate({ target: agentSecrets.key, set: { value: stored, updatedAt: new Date() } })
    return { ok: true, last4: last4Of(clean) }
  } catch {
    return { ok: false, reason: 'db_error' }
  }
}

export async function removePaystackKey(kind: VaultKind): Promise<boolean> {
  try {
    await db.delete(agentSecrets).where(eq(agentSecrets.key, kind))
    return true
  } catch {
    return false
  }
}

async function paystackFetch(path: string, init: { method?: string; body?: Record<string, unknown> } = {}): Promise<{ status: boolean; message?: string; data?: never }> {
  const { secretKey } = await getPaystackKeys()
  if (!secretKey) throw new PaystackError('Paystack is not configured on the server.')
  const res = await fetch(`${API_BASE}${path}`, {
    method: init.method || 'GET',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      ...(init.body ? { 'Content-Type': 'application/json' } : {}),
    },
    ...(init.body ? { body: JSON.stringify(init.body) } : {}),
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null)
  if (!res) throw new PaystackError('Could not reach Paystack. Please try again.')
  const json = await res.json().catch(() => null) as { status?: boolean; message?: string; data?: unknown } | null
  if (!res.ok || !json?.status) {
    throw new PaystackError(json?.message || `Paystack request failed (${res.status}).`, res.status)
  }
  return json as never
}

export type VerifiedTransaction = {
  status: string
  reference: string
  amountMinor: number
  currency: string
  feesMinor: number | null
  channel: string | null
  paidAt: string | null
  providerId: number | null
}

export async function verifyTransaction(reference: string): Promise<VerifiedTransaction> {
  const json = await paystackFetch(`/transaction/verify/${encodeURIComponent(reference)}`) as unknown as { data: Record<string, unknown> }
  const d = json.data || {}
  return {
    status: String(d.status || ''),
    reference: String(d.reference || reference),
    amountMinor: Number(d.amount || 0),
    currency: String(d.currency || ''),
    feesMinor: d.fees != null ? Number(d.fees) : null,
    channel: typeof d.channel === 'string' ? d.channel : null,
    paidAt: typeof d.paid_at === 'string' ? d.paid_at : null,
    providerId: typeof d.id === 'number' ? d.id : null,
  }
}

export async function initializeTransaction(input: {
  email: string
  amountMinor: number
  reference: string
  callbackUrl: string
  metadata: Record<string, unknown>
}): Promise<{ authorizationUrl: string; accessCode: string; reference: string }> {
  const json = await paystackFetch('/transaction/initialize', {
    method: 'POST',
    body: {
      email: input.email,
      amount: String(input.amountMinor),
      currency: 'GHS',
      reference: input.reference,
      callback_url: input.callbackUrl,
      metadata: JSON.stringify(input.metadata),
      channels: ['card', 'mobile_money', 'bank', 'ussd', 'qr'],
    },
  }) as unknown as { data: { authorization_url: string; access_code: string; reference: string } }
  return {
    authorizationUrl: json.data.authorization_url,
    accessCode: json.data.access_code,
    reference: json.data.reference,
  }
}

export async function createRefund(reference: string, amountMinor?: number): Promise<{ status: string }> {
  const json = await paystackFetch('/refund', {
    method: 'POST',
    body: { transaction: reference, ...(amountMinor ? { amount: String(amountMinor) } : {}) },
  }) as unknown as { data: { status?: string } }
  return { status: String(json.data?.status || 'processing') }
}

export async function listTransactions(perPage = 50): Promise<Array<{ reference: string; status: string; amountMinor: number; currency: string }>> {
  const json = await paystackFetch(`/transaction?perPage=${perPage}&page=1`) as unknown as { data: Array<Record<string, unknown>> }
  return (json.data || []).map((d) => ({
    reference: String(d.reference || ''),
    status: String(d.status || ''),
    amountMinor: Number(d.amount || 0),
    currency: String(d.currency || ''),
  }))
}

/** Lightweight live check used by the admin “Test key” button (never echoes the key). */
export async function testSecretKey(secretKey: string): Promise<{ ok: boolean; error?: string }> {
  try {
    const res = await fetch(`${API_BASE}/balance`, {
      headers: { Authorization: `Bearer ${secretKey}` },
      signal: AbortSignal.timeout(12_000),
    }).catch(() => null)
    if (!res) return { ok: false, error: 'Could not reach Paystack.' }
    const json = await res.json().catch(() => null) as { status?: boolean; message?: string } | null
    if (!res.ok || !json?.status) return { ok: false, error: `${res.status}: ${json?.message || 'Key rejected by Paystack.'}`.slice(0, 240) }
    return { ok: true }
  } catch (error) {
    return { ok: false, error: String((error as Error)?.message || 'Request failed').slice(0, 240) }
  }
}

export type InitializeResult =
  | { ok: true; reference: string; authorizationUrl: string; amountGhs: number; expiresAt: string }
  | { ok: false; error: string; status: number }

const ACCEPTED_STATUSES = ['Quoted', 'Approved', 'Delivered', 'In Progress', 'In review', 'Changes Requested', 'Revision', 'Assigned']

/**
 * Create (or reuse) a payment link for a ticket. Amount comes only from the
 * stored quote on the server. When contact is provided it must match the
 * brief's contact (client-initiated); admins pass adminBypass.
 */
export async function initializeForTicket(input: {
  ticketRef: string
  contact?: string
  origin: string
  adminBypass?: boolean
}): Promise<InitializeResult> {
  const { secretKey } = await getPaystackKeys()
  if (!secretKey) return { ok: false, error: 'Payments are not configured yet. Please chat with us and we’ll help.', status: 503 }

  const [ticket] = await db.select({
    id: submissions.id, ticketId: submissions.ticketId, priceGhs: submissions.priceGhs,
    clientContact: submissions.clientContact, status: submissions.status, paidAt: submissions.paidAt,
  }).from(submissions)
    .where(sql`replace(upper(${submissions.ticketId}), '-', '') = ${input.ticketRef.replace(/-/g, '').toUpperCase()}`)
    .limit(1)
  if (!ticket) return { ok: false, error: 'Ticket not found.', status: 404 }
  if (!input.adminBypass) {
    const contact = contactKey(input.contact || '')
    if (!contact) return { ok: false, error: 'Enter the phone number or email used for this ticket.', status: 400 }
    if (contactKey(ticket.clientContact) !== contact) return { ok: false, error: 'That contact does not match this ticket.', status: 403 }
  }
  const price = Number(ticket.priceGhs || 0)
  if (!(price > 0)) return { ok: false, error: 'This ticket has no quote to pay yet.', status: 400 }
  if (!ACCEPTED_STATUSES.includes(ticket.status || '')) {
    return { ok: false, error: 'Payment opens once your quote is ready.', status: 409 }
  }

  const ledger = await db.select({ total: sql<number>`coalesce(sum(${payments.amountGhs}),0)` })
    .from(payments)
    .where(and(eq(payments.submissionId, ticket.id), eq(payments.status, 'paid')))
  const alreadyPaid = Number(ledger[0]?.total ?? 0)
  const ops = await loadOperationsConfig()
  const charge = computeChargeAmount({ priceGhs: price, alreadyPaidGhs: alreadyPaid, depositPercent: ops.depositPercent })
  if (charge.amountMinor <= 0) return { ok: false, error: 'This ticket is already paid in full.', status: 409 }

  const email = (ticket.clientContact && ticket.clientContact.includes('@'))
    ? ticket.clientContact.trim().toLowerCase()
    : null

  // Claim exactly one pending reference per ticket under an advisory lock.
  // Concurrent requests queue on the lock, then reuse the winner's row, so
  // a double tap cannot mint two charges. The §26 partial unique index on
  // (submission_id) where pending is the final guard.
  for (let attempt = 0; attempt < 3; attempt++) {
    const now = new Date()
    let row: { id: number; reference: string; authorizationUrl: string | null; linkExpiresAt: Date | null; status: string } | undefined
    try {
      await db.transaction(async (tx) => {
        await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${'paystack-init:' + ticket.id}))`)
        await tx.update(paystackPayments)
          .set({ status: 'expired', updatedAt: now })
          .where(and(
            eq(paystackPayments.submissionId, ticket.id),
            eq(paystackPayments.status, 'pending'),
            lt(paystackPayments.linkExpiresAt, now),
          ))
        await tx.update(paystackPayments)
          .set({ status: 'superseded', updatedAt: now })
          .where(and(
            eq(paystackPayments.submissionId, ticket.id),
            eq(paystackPayments.status, 'pending'),
            ne(paystackPayments.amountMinor, charge.amountMinor),
          ))
        const [existing] = await tx.select().from(paystackPayments)
          .where(and(eq(paystackPayments.submissionId, ticket.id), eq(paystackPayments.status, 'pending')))
          .orderBy(desc(paystackPayments.createdAt))
          .limit(1)
        if (existing) {
          row = existing
        } else {
          const reference = generateReference(ticket.ticketId)
          const expiresAt = new Date(now.getTime() + LINK_TTL_MS)
          const [inserted] = await tx.insert(paystackPayments).values({
            submissionId: ticket.id,
            reference,
            amountMinor: charge.amountMinor,
            amountGhs: charge.amountGhs.toFixed(2),
            expectedGhs: charge.amountGhs.toFixed(2),
            currency: 'GHS',
            status: 'pending',
            linkExpiresAt: expiresAt,
          }).returning({ id: paystackPayments.id, reference: paystackPayments.reference, authorizationUrl: paystackPayments.authorizationUrl, linkExpiresAt: paystackPayments.linkExpiresAt, status: paystackPayments.status })
          row = inserted
        }
      })
    } catch (claimError) {
      // Unique-index race with a writer outside the lock: re-claim and reuse.
      console.error('Paystack claim failed, retrying:', claimError)
      continue
    }
    if (!row) continue

    // Another request may be initialising this same reference right now.
    // Give it a brief moment to store the authorization URL before trying.
    for (let wait = 0; wait < 20 && !row.authorizationUrl && row.status === 'pending'; wait++) {
      await new Promise((r) => setTimeout(r, 250))
      const [fresh] = await db.select().from(paystackPayments).where(eq(paystackPayments.id, row.id)).limit(1)
      if (!fresh) break
      row = fresh
    }
    if (row.authorizationUrl && row.linkExpiresAt && row.linkExpiresAt.getTime() > Date.now()) {
      return { ok: true, reference: row.reference, authorizationUrl: row.authorizationUrl, amountGhs: charge.amountGhs, expiresAt: row.linkExpiresAt.toISOString() }
    }
    if (row.status === 'paid') {
      return { ok: false, error: 'This ticket is already paid in full.', status: 409 }
    }
    if (row.status !== 'pending') continue

    const payerEmail = email || `customer-${row.reference.toLowerCase()}@no-reply.gemini-nexus.com`
    try {
      const init = await initializeTransaction({
        email: payerEmail,
        amountMinor: charge.amountMinor,
        reference: row.reference,
        callbackUrl: `${input.origin.replace(/\/+$/, '')}/track?id=${encodeURIComponent(ticket.ticketId)}&payment=return&reference=${encodeURIComponent(row.reference)}`,
        metadata: { ticket_id: ticket.id, ticket_ref: ticket.ticketId },
      })
      const updated = await db.update(paystackPayments)
        .set({ authorizationUrl: init.authorizationUrl, accessCode: init.accessCode, updatedAt: new Date() })
        .where(and(eq(paystackPayments.id, row.id), eq(paystackPayments.status, 'pending')))
        .returning({ id: paystackPayments.id })
      if (!updated.length) continue
      await db.update(submissions).set({ paystackReference: row.reference }).where(eq(submissions.id, ticket.id))
      return { ok: true, reference: row.reference, authorizationUrl: init.authorizationUrl, amountGhs: charge.amountGhs, expiresAt: row.linkExpiresAt?.toISOString() || '' }
    } catch (error) {
      console.error('Paystack initialize failed:', error)
      // The transaction may still exist at Paystack (lost response / a
      // concurrent request initialised this same reference). Verify before
      // abandoning the reference: a success is recorded, anything else
      // marks the row failed and the loop mints a fresh reference.
      try {
        const verified = await verifyTransaction(row.reference)
        if (verified.status === 'success') {
          await recordVerifiedPayment(row.reference, verified)
          return { ok: false, error: 'This ticket is already paid in full.', status: 409 }
        }
        await db.update(paystackPayments).set({ status: 'failed', updatedAt: new Date() })
          .where(and(eq(paystackPayments.id, row.id), eq(paystackPayments.status, 'pending')))
        continue
      } catch {
        await db.update(paystackPayments).set({ status: 'failed', updatedAt: new Date() })
          .where(and(eq(paystackPayments.id, row.id), eq(paystackPayments.status, 'pending')))
        return { ok: false, error: error instanceof PaystackError ? error.message : 'Could not start the payment. Please try again.', status: 502 }
      }
    }
  }
  return { ok: false, error: 'Could not start the payment. Please try again.', status: 502 }
}

export type RecordResult =
  | { ok: true; alreadyRecorded: boolean }
  | { ok: false; error: string }

/**
 * Record a verified successful Paystack transaction exactly once.
 * Re-verifies amount/currency/reference against our row before writing.
 */
export async function recordVerifiedPayment(reference: string, verified: VerifiedTransaction): Promise<RecordResult> {
  const [row] = await db.select().from(paystackPayments).where(eq(paystackPayments.reference, reference)).limit(1)
  if (!row) return { ok: false, error: 'unknown_reference' }
  if (verified.status !== 'success') return { ok: false, error: `transaction_status_${verified.status || 'unknown'}` }
  if (verified.currency !== 'GHS') return { ok: false, error: 'currency_mismatch' }
  if (verified.amountMinor !== Number(row.amountMinor)) return { ok: false, error: 'amount_mismatch' }
  if (row.status === 'paid') return { ok: true, alreadyRecorded: true }

  const amountGhs = fromMinorUnits(verified.amountMinor)
  const paidAt = verified.paidAt ? new Date(verified.paidAt) : new Date()
  let alreadyRecorded = false
  let receiptEmail: string | null = null
  let receiptTicketRef: string | null = null
  await db.transaction(async (tx) => {
    // Lock the payment row so a webhook racing an admin verify cannot
    // insert a second ledger row for the same reference.
    const [locked] = await tx.select().from(paystackPayments).where(eq(paystackPayments.id, row.id)).for('update')
    if (locked?.status === 'paid') { alreadyRecorded = true; return }
    await tx.update(paystackPayments).set({
      status: 'paid',
      channel: verified.channel,
      feesGhs: verified.feesMinor != null ? (verified.feesMinor / 100).toFixed(2) : null,
      providerTransactionId: verified.providerId,
      paidAt,
      updatedAt: new Date(),
    }).where(eq(paystackPayments.id, row.id))
    const [existingLedger] = await tx.select({ id: payments.id }).from(payments)
      .where(eq(payments.reference, reference)).limit(1)
    if (!existingLedger) {
      await tx.insert(payments).values({
        submissionId: row.submissionId,
        amountGhs: amountGhs.toFixed(2),
        method: 'Paystack',
        status: 'paid',
        reference,
        note: 'Paystack online payment',
        recordedBy: null,
        paidAt,
      })
    }
    const [ticket] = await tx.select({ ticketId: submissions.ticketId, clientContact: submissions.clientContact, priceGhs: submissions.priceGhs, paidAt: submissions.paidAt, status: submissions.status })
      .from(submissions).where(eq(submissions.id, row.submissionId)).limit(1)
    const [sumRows] = await tx.select({ total: sql<number>`coalesce(sum(${payments.amountGhs}),0)` })
      .from(payments).where(and(eq(payments.submissionId, row.submissionId), eq(payments.status, 'paid')))
    const cumulative = Number(sumRows?.total ?? 0)
    const price = Number(ticket?.priceGhs || 0)
    if (ticket && cumulative >= price - 0.005 && !ticket.paidAt) {
      await tx.update(submissions).set({ paidAt: paidAt, paymentMethod: 'Paystack', status: 'Paid', paystackReference: reference })
        .where(eq(submissions.id, row.submissionId))
    } else if (ticket) {
      await tx.update(submissions).set({ paystackReference: reference }).where(eq(submissions.id, row.submissionId))
    }
    await tx.insert(ticketEvents).values({
      submissionId: row.submissionId,
      actorId: null,
      actorName: 'Paystack',
      type: 'payment',
      toValue: `GHS ${amountGhs.toFixed(2)} · Paystack`,
      detail: reference,
    })
    receiptTicketRef = ticket?.ticketId || null
    const contact = (ticket?.clientContact || '').trim().toLowerCase()
    receiptEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) ? contact : null
  })
  if (alreadyRecorded) return { ok: true, alreadyRecorded: true }
  await db.insert(auditLogs).values({
    actorId: null, actorEmail: 'system@paystack', actorRole: 'system',
    action: 'payment.paystack_success', entity: 'submission', entityId: String(row.submissionId),
    detail: { reference, amountGhs, channel: verified.channel },
  }).catch(() => null)

  // Receipt email when the brief contact is an email address (Group 1).
  // Best-effort: SMTP may be unconfigured, and a failed send never un-records
  // the payment — the webhook remains the source of truth.
  if (receiptEmail) {
    const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!))
    await sendEmail({
      to: receiptEmail,
      subject: `Gemini Nexus payment received · ${receiptTicketRef || 'your brief'}`,
      html: `<p>Thank you — we have received your payment of <strong>GHS ${amountGhs.toFixed(2)}</strong>.</p><p>Ticket: ${esc(receiptTicketRef || '')}<br>Paystack reference: ${esc(reference)}<br>Date: ${esc(paidAt.toISOString())}</p><p>You can follow your brief on the tracking page with your ticket number. If you need anything, continue in Live Chat.</p>`,
    }).catch(() => null)
  }
  return { ok: true, alreadyRecorded: false }
}

/** Apply a refund (webhook or admin action) to the ticket's existing refund fields. */
export async function recordRefundByReference(reference: string, refundGhs: number, actorUserId: number | null): Promise<RecordResult> {
  const [row] = await db.select().from(paystackPayments).where(eq(paystackPayments.reference, reference)).limit(1)
  if (!row) return { ok: false, error: 'unknown_reference' }
  const paid = Number(row.amountGhs || 0)
  const now = new Date()
  let refund = 0
  let after = 0
  let alreadyApplied = false
  await db.transaction(async (tx) => {
    // Lock both rows so concurrent refund calls (webhook + admin) cannot
    // both read the same pre-refund total and over-apply.
    await tx.select({ id: paystackPayments.id }).from(paystackPayments).where(eq(paystackPayments.id, row.id)).for('update')
    const [ticket] = await tx.select({
      refundAmountGhs: submissions.refundAmountGhs,
    }).from(submissions).where(eq(submissions.id, row.submissionId)).for('update')
    const before = Number(ticket?.refundAmountGhs || 0)
    refund = roundGhs(Math.min(Math.max(0, refundGhs), Math.max(0, paid - before)))
    if (refund <= 0) { alreadyApplied = true; refund = 0 }
    after = roundGhs(before + refund)
    const fully = after >= paid - 0.005
    if (!alreadyApplied) {
      await tx.update(paystackPayments)
        .set({ status: fully ? 'refunded' : 'partially_refunded', updatedAt: now })
        .where(eq(paystackPayments.id, row.id))
      await tx.update(submissions).set({
        refundStatus: 'refunded',
        refundAmountGhs: after.toFixed(2),
        refundedAt: now,
        refundedBy: actorUserId,
      }).where(eq(submissions.id, row.submissionId))
    }
  })
  if (alreadyApplied) return { ok: true, alreadyRecorded: true }
  await db.insert(auditLogs).values({
    actorId: actorUserId, actorEmail: 'system@paystack', actorRole: actorUserId ? 'staff' : 'system',
    action: 'payment.paystack_refund', entity: 'submission', entityId: String(row.submissionId),
    detail: { reference, refundGhs: refund, totalRefundedGhs: after },
  }).catch(() => null)
  return { ok: true, alreadyRecorded: false }
}

/**
 * Daily reconciliation (Group 1): compare Paystack's most recent
 * transactions with our payment rows and ledger. Read-only — mismatches
 * are audit-logged for the admin Payments panel, never auto-corrected.
 */
export async function reconcileRecentPaystackTransactions(perPage = 100) {
  const { secretKey } = await getPaystackKeys()
  if (!secretKey) return { skipped: true, checked: 0, mismatches: [] as Array<{ reference: string; issue: string }> }
  const live = await listTransactions(perPage)
  const ours = live.filter((t) => t.reference.startsWith('GNX-'))
  const refs = ours.map((t) => t.reference)
  const rows = refs.length
    ? await db.select({ reference: paystackPayments.reference, status: paystackPayments.status, amountMinor: paystackPayments.amountMinor })
      .from(paystackPayments).where(inArray(paystackPayments.reference, refs))
    : []
  const byRef = new Map(rows.map((r) => [r.reference, r]))
  const ledgerRefs = new Set<string>()
  if (refs.length) {
    const ledger = await db.select({ reference: payments.reference }).from(payments)
      .where(and(inArray(payments.reference, refs), eq(payments.status, 'paid')))
    for (const l of ledger) if (l.reference) ledgerRefs.add(l.reference)
  }
  const mismatches: Array<{ reference: string; issue: string }> = []
  for (const tx of ours) {
    if (tx.status !== 'success') continue
    const local = byRef.get(tx.reference)
    if (tx.currency !== 'GHS') {
      mismatches.push({ reference: tx.reference, issue: `currency ${tx.currency || 'unknown'} at Paystack` })
    } else if (!local) {
      mismatches.push({ reference: tx.reference, issue: 'successful at Paystack but no local payment row' })
    } else if (local.status !== 'paid') {
      mismatches.push({ reference: tx.reference, issue: `successful at Paystack but local status is ${local.status}` })
    } else if (Number(local.amountMinor) !== tx.amountMinor) {
      mismatches.push({ reference: tx.reference, issue: 'amount differs from Paystack' })
    } else if (!ledgerRefs.has(tx.reference)) {
      mismatches.push({ reference: tx.reference, issue: 'paid locally without a ledger entry' })
    }
  }
  if (mismatches.length) {
    await db.insert(auditLogs).values({
      actorId: null, actorEmail: 'system@cron', actorRole: 'system',
      action: 'payment.reconciliation_mismatch', entity: 'paystack_payment', entityId: 'reconciliation',
      detail: { count: mismatches.length, mismatches: mismatches.slice(0, 20) },
    }).catch(() => null)
  }
  return { skipped: false, checked: ours.length, mismatches }
}
