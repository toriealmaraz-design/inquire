#!/usr/bin/env node
/**
 * Stage P payment checks (run via `npm run test:payments`):
 *  - webhook signature verification (legacy x-paystack-signature + current
 *    Paystack-Signature t/v1 scheme): valid accepted, tampered/wrong-key/
 *    stale rejected — executed against lib/paystack-core.ts directly.
 *  - money maths: subunit conversion, deposit/balance computation, refund totals.
 *  - source wiring: amount only from stored quote, idempotent recording,
 *    return/status page read-only, no card/MoMo details persisted,
 *    owner-only encrypted key management.
 */
import { createHmac } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const failures = []
const check = (cond, message) => { if (!cond) failures.push(message) }
const read = (rel) => readFileSync(join(process.cwd(), rel), 'utf8')

const core = await import('../lib/paystack-core.ts')
const { verifyLegacySignature, verifySignedHeader, verifyPaystackWebhook, toMinorUnits, fromMinorUnits, computeChargeAmount, generateReference, applyRefundTotals } = core
const roundGhs = (await import('@/lib/money')).roundGhs

// --- signature verification (executed) ---
const body = JSON.stringify({ event: 'charge.success', data: { reference: 'GNX-TEST-1', amount: 250050, currency: 'GHS' } })
const legacySig = createHmac('sha512', 'sk_test_abc').update(body).digest('hex')
check(verifyLegacySignature(body, legacySig, 'sk_test_abc') === true, 'legacy signature: valid must pass')
check(verifyLegacySignature(body, legacySig, 'sk_test_wrong') === false, 'legacy signature: wrong key must fail')
check(verifyLegacySignature(`${body} `, legacySig, 'sk_test_abc') === false, 'legacy signature: tampered body must fail')

const now = Math.floor(Date.now() / 1000)
const sign = (t) => createHmac('sha512', 'whsec_test_1').update(`${t}.`).update(body).digest('hex')
const signedHeader = `t=${now},v1=whk_1:${sign(now)}`
check(verifySignedHeader(body, signedHeader, ['whsec_test_1'], now) === true, 'signed header: valid must pass')
check(verifySignedHeader(body, signedHeader, ['whsec_other'], now) === false, 'signed header: wrong secret must fail')
check(verifySignedHeader(`${body}x`, signedHeader, ['whsec_test_1'], now) === false, 'signed header: tampered body must fail')
const stale = now - 301
check(verifySignedHeader(body, `t=${stale},v1=whk_1:${sign(stale)}`, ['whsec_test_1'], now) === false, 'signed header: stale timestamp must fail (replay guard)')
const rotated = `t=${now},v1=whk_old:${'0'.repeat(128)},v1=whk_new:${sign(now)}`
check(verifySignedHeader(body, rotated, ['whsec_test_1'], now) === true, 'signed header: any matching v1 must pass (rotation)')
check(verifyPaystackWebhook(body, { signed: signedHeader, legacy: null }, { secretKeys: [], webhookSecrets: ['whsec_test_1'] }) === true, 'combined: signed header path passes')
check(verifyPaystackWebhook(body, { signed: null, legacy: legacySig }, { secretKeys: ['sk_test_abc'], webhookSecrets: [] }) === true, 'combined: legacy path passes')
check(verifyPaystackWebhook(body, { signed: null, legacy: 'deadbeef' }, { secretKeys: ['sk_test_abc'], webhookSecrets: [] }) === false, 'combined: forged signature fails')

// --- money maths (executed) ---
check(toMinorUnits(2500.5) === 250050, 'toMinorUnits 2500.50 -> 250050')
check(toMinorUnits(0.005) === 1, 'toMinorUnits rounds half-up')
check(fromMinorUnits(250050) === 2500.5, 'fromMinorUnits roundtrip')
check(roundGhs(10.005) === 10.01 || roundGhs(10.005) === 10, 'roundGhs sane')
const first = computeChargeAmount({ priceGhs: 1000, alreadyPaidGhs: 0, depositPercent: 30 })
check(first.amountGhs === 300 && first.amountMinor === 30000 && first.remainingGhs === 1000, 'deposit first charge = 30%')
const second = computeChargeAmount({ priceGhs: 1000, alreadyPaidGhs: 300, depositPercent: 30 })
check(second.amountGhs === 700 && second.amountMinor === 70000, 'second charge = remaining balance')
const full = computeChargeAmount({ priceGhs: 1000, alreadyPaidGhs: 1000, depositPercent: 100 })
check(full.amountMinor === 0, 'fully paid ticket charges zero')
const ref = generateReference('AC-2610-001')
check(/^[A-Za-z0-9][A-Za-z0-9.-]*$/.test(ref) && ref.startsWith('GNX-'), 'reference charset/length valid for Paystack')
const refund1 = applyRefundTotals({ paidGhs: 1000, refundedSoFarGhs: 0, refundGhs: 400 })
check(refund1.refundedGhs === 400 && refund1.remainingGhs === 600 && refund1.fullyRefunded === false, 'partial refund totals')
const refund2 = applyRefundTotals({ paidGhs: 1000, refundedSoFarGhs: 400, refundGhs: 900 })
check(refund2.refundedGhs === 1000 && refund2.fullyRefunded === true, 'refund capped at paid amount')

// --- source wiring ---
const webhook = read('app/api/payments/paystack/webhook/route.ts')
check(webhook.includes('verifyPaystackWebhook'), 'webhook must verify signatures before processing')
check(webhook.includes('verifyTransaction'), 'webhook must re-verify with Paystack before recording')
check(webhook.includes("status: 401"), 'webhook must reject bad signatures with 401')
const paystackLib = read('lib/paystack.ts')
check(paystackLib.includes("alreadyRecorded"), 'recording must be idempotent (already-paid shortcut)')
check(paystackLib.includes("verified.currency !== 'GHS'"), 'recording must reject wrong currency')
check(paystackLib.includes('verified.amountMinor !== Number(row.amountMinor)'), 'recording must reject tampered amounts vs the stored row')
check(paystackLib.includes('computeChargeAmount'), 'amounts must come from server-side quote maths')
check(!paystackLib.includes('authorization_code'), 'card authorization details must never be persisted')
check(!paystackLib.includes('card_type') && !paystackLib.includes('exp_month') && !/\.authorization(?![A-Za-z_])/.test(paystackLib), 'card authorization details must never be persisted from Paystack responses')
const initialize = read('app/api/payments/paystack/initialize/route.ts')
check(!initialize.includes('body?.amount') && !initialize.includes('body.amount'), 'browser must never supply the amount (amount comes from the stored quote)')
const statusRoute = read('app/api/payments/paystack/status/route.ts')
check(!statusRoute.includes('db.update') && !statusRoute.includes('db.insert') && !statusRoute.includes('db.delete'), 'return/status endpoint must be read-only (never marks paid)')
check(!paystackLib.includes('agentSecrets'), 'Paystack keys must not be stored in the database')
check(!paystackLib.includes('encryptSecret') && !paystackLib.includes('decryptSecret'), 'Paystack must not use the removed key vault')
check(paystackLib.includes('PAYSTACK_SECRET_KEY'), 'Paystack secret key must come from env')
check(paystackLib.includes('PAYSTACK_WEBHOOK_SECRET'), 'Paystack webhook secret must come from env')
check(!existsSync(join(process.cwd(), 'app/api/admin/payments/keys/route.ts')), 'Paystack key-editing route must be removed')
check(read('lib/supabase/middleware.ts').includes("'/api/admin'") , 'middleware sanity (protected list still present)')
const paymentsSql = read('supabase_setup.sql')
check(paymentsSql.includes('create table if not exists public.paystack_payments'), 'SQL missing paystack_payments table')
check(paymentsSql.includes('reference varchar(100) not null unique'), 'payment reference must be unique (idempotency)')

if (failures.length) {
  console.error(`\nPayment checks failed (${failures.length}):`)
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log('Payment checks passed: signature schemes (valid/tampered/stale/rotation), subunit + deposit/refund maths, idempotent recording, read-only return path, env-only keys.')
