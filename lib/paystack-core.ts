import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

/**
 * Pure Paystack helpers (no DB/env access — unit-testable via
 * scripts/check-payments.mjs): webhook signature verification (current
 * `Paystack-Signature` scheme + legacy `x-paystack-signature`), subunit
 * money maths, charge computation, and refund totals. Current API shapes
 * verified against Paystack docs (Dec 2026):
 *  - Initialize: POST /transaction/initialize {email, amount (subunit string),
 *    currency, reference, callback_url, metadata (stringified JSON)}
 *    → data.authorization_url
 *  - Verify: GET /transaction/verify/:reference → data.status/amount/currency/fees/channel/paid_at
 *  - Webhook (new): Paystack-Signature: t=<unix>,v1=<kid>:<hex128> —
 *    HMAC-SHA512(secret, `${t}.${rawBody}`), 300s tolerance, any v1 may match.
 *  - Webhook (legacy): x-paystack-signature = HMAC-SHA512(secretKey, rawBody).
 */

const HEX128 = /^[0-9a-f]{128}$/

function safeEqualHex(a: Buffer, hex: string): boolean {
  if (!HEX128.test(hex)) return false
  const b = Buffer.from(hex, 'hex')
  return a.length === b.length && timingSafeEqual(a, b)
}

/** Legacy scheme: HMAC-SHA512(rawBody, secretKey) as 128-char hex. */
export function verifyLegacySignature(rawBody: Buffer | string, signature: string | null | undefined, secretKey: string): boolean {
  if (!signature || !secretKey) return false
  const body = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody)
  const expected = createHmac('sha512', secretKey).update(body).digest()
  return safeEqualHex(expected, signature.trim().toLowerCase())
}

/**
 * Current scheme: `Paystack-Signature: t=...,v1=kid:hex(,v1=kid2:hex2)`.
 * HMAC-SHA512(webhookSigningSecret, `${t}.${rawBody}`); any v1 may match;
 * timestamps more than 300s from server time are rejected (replay guard).
 */
export function verifySignedHeader(
  rawBody: Buffer | string,
  header: string | null | undefined,
  webhookSecrets: string[],
  nowSeconds: number = Math.floor(Date.now() / 1000),
): boolean {
  if (!header || !webhookSecrets.length) return false
  const body = Buffer.isBuffer(rawBody) ? rawBody : Buffer.from(rawBody)
  let t: number | null = null
  const signatures: string[] = []
  for (const part of header.split(',')) {
    const i = part.indexOf('=')
    if (i === -1) continue
    const key = part.slice(0, i).trim()
    const value = part.slice(i + 1).trim()
    if (key === 't') {
      if (t !== null || !/^[0-9]+$/.test(value)) return false
      t = Number(value)
    } else if (key === 'v1') {
      const j = value.indexOf(':')
      if (j !== -1) signatures.push(value.slice(j + 1).trim().toLowerCase())
    }
  }
  if (t === null || !signatures.length) return false
  if (Math.abs(nowSeconds - t) > 300) return false
  const payload = Buffer.concat([Buffer.from(`${t}.`), body])
  for (const secret of webhookSecrets) {
    if (!secret) continue
    const expected = createHmac('sha512', secret).update(payload).digest()
    for (const hex of signatures) {
      if (safeEqualHex(expected, hex)) return true
    }
  }
  return false
}

/** Accept an event verified under either scheme (new header preferred when present). */
export function verifyPaystackWebhook(
  rawBody: Buffer | string,
  headers: { signed?: string | null; legacy?: string | null },
  secrets: { secretKeys: string[]; webhookSecrets: string[] },
): boolean {
  if (headers.signed && secrets.webhookSecrets.length) {
    return verifySignedHeader(rawBody, headers.signed, secrets.webhookSecrets)
  }
  if (headers.legacy) {
    return secrets.secretKeys.some((s) => verifyLegacySignature(rawBody, headers.legacy, s))
  }
  // No signed header but webhook secrets configured: fall back to legacy if a
  // legacy signature arrived; otherwise reject (cannot verify).
  return secrets.secretKeys.some((s) => verifyLegacySignature(rawBody, headers.legacy || '', s))
}

/** GHS major → minor units (pesewas), rounded half-up to the nearest pesewa. */
export function toMinorUnits(ghs: number): number {
  return Math.round(Number(ghs) * 100)
}

export function fromMinorUnits(minor: number): number {
  return Math.round((Number(minor) / 100) * 100) / 100
}

export function roundGhs(n: number): number {
  return Math.round(Number(n) * 100) / 100
}

/**
 * Charge computation: first payment takes depositPercent of the quote;
 * later payments take the remaining balance. Never exceeds the balance.
 */
export function computeChargeAmount(input: {
  priceGhs: number
  alreadyPaidGhs: number
  depositPercent: number
}): { amountGhs: number; amountMinor: number; remainingGhs: number } {
  const price = roundGhs(Math.max(0, Number(input.priceGhs) || 0))
  const paid = roundGhs(Math.max(0, Number(input.alreadyPaidGhs) || 0))
  const remaining = roundGhs(Math.max(0, price - paid))
  const pct = Math.min(100, Math.max(0, Number(input.depositPercent) || 100))
  const target = paid <= 0 ? roundGhs((price * pct) / 100) : remaining
  const amountGhs = Math.min(target, remaining)
  return { amountGhs, amountMinor: toMinorUnits(amountGhs), remainingGhs: remaining }
}

/** Unique Paystack reference (alphanumerics and dashes only, per API rules). */
export function generateReference(ticketRef: string): string {
  const clean = String(ticketRef || 'ticket').replace(/[^A-Za-z0-9-]/g, '').toUpperCase().slice(0, 24)
  const rand = randomBytes(6).toString('hex').toUpperCase()
  return `GNX-${clean}-${Date.now().toString(36).toUpperCase()}-${rand}`
}

/** Refund bookkeeping: cumulative refunds never exceed what was paid. */
export function applyRefundTotals(input: {
  paidGhs: number
  refundedSoFarGhs: number
  refundGhs: number
}): { refundedGhs: number; remainingGhs: number; fullyRefunded: boolean } {
  const paid = roundGhs(Math.max(0, Number(input.paidGhs) || 0))
  const before = roundGhs(Math.max(0, Number(input.refundedSoFarGhs) || 0))
  const refund = roundGhs(Math.min(Math.max(0, Number(input.refundGhs) || 0), Math.max(0, paid - before)))
  const refundedGhs = roundGhs(before + refund)
  return { refundedGhs, remainingGhs: roundGhs(paid - refundedGhs), fullyRefunded: paid > 0 && refundedGhs >= paid }
}
