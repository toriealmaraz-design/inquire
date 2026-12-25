#!/usr/bin/env node
/**
 * Group 1 checks (run via `npm run test:group1`):
 *  - executed idempotency-key generation + payload hashing rules;
 *  - source wiring: server idempotency on every create route, client keys
 *    on the matching forms, locked Paystack recording + reference reuse,
 *    receipt records/email, daily reconciliation, SQL §26.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const read = (rel) => readFileSync(join(root, rel), 'utf8')
const failures = []
const check = (cond, message) => { if (!cond) failures.push(message) }
const has = (text, needle) => text.includes(needle)

const { newIdempotencyKey } = await import('../lib/idempotency-key.ts')
const k1 = newIdempotencyKey()
const k2 = newIdempotencyKey()
check(/^[A-Za-z0-9_-]{8,80}$/.test(k1), 'generated key must match the server key format')
check(k1 !== k2, 'generated keys must be unique per form instance')

// Payload hashing is exercised through the compiled helper in lib/idempotency
// only via source inspection (it imports the DB); the pure rules live here.
const idempotencyLib = read('lib/idempotency.ts')
check(has(idempotencyLib, 'stableStringify'), 'payload hashing must be key-order stable')
check(has(idempotencyLib, 'onConflictDoNothing'), 'claim must be atomic (insert-or-replay)')
check(has(idempotencyLib, "'Idempotency-Replayed'"), 'replays must be marked')
check(has(idempotencyLib, '24 * 60 * 60 * 1000'), 'keys must expire after 24 hours')
check(has(idempotencyLib, 'status === 422') || has(idempotencyLib, '{ status: 422 }'), 'key reuse with a different payload must be rejected')
check(has(idempotencyLib, '{ status: 409 }'), 'in-flight repeats must get a retryable 409')

// --- server routes ---
for (const [rel, scope] of [
  ['app/api/submissions/route.ts', 'submissions.create'],
  ['app/api/payments/paystack/initialize/route.ts', 'payments.initialize'],
  ['app/api/admin/payments/route.ts', 'payments.refund'],
  ['app/api/admin/tickets/[id]/notes/route.ts', 'ticket.notes'],
  ['app/api/admin/tickets/[id]/payments/route.ts', 'ticket.payments'],
  ['app/api/admin/payouts/specialists/route.ts', 'payouts.specialists'],
  ['app/api/admin/payout-batch/route.ts', 'payouts.agent_receipt'],
]) {
  const src = read(rel)
  check(has(src, 'runIdempotent'), `${rel}: must run through the idempotency helper`)
  check(has(src, scope), `${rel}: must use scope ${scope}`)
}
check(has(read('app/api/submissions/route.ts'), 'idempotencyKey: idempotencyKeyFrom(request)'), 'brief insert must persist the submission key as the DB guard')

// --- Paystack core ---
const paystack = read('lib/paystack.ts')
check(has(paystack, 'pg_advisory_xact_lock'), 'initialise must claim the pending reference under an advisory lock')
check(has(paystack, "status: 'superseded'"), 'changed-amount pendings must be superseded, not duplicated')
check(has(paystack, ".for('update')"), 'payment/refund recording must lock rows inside the transaction')
check(has(paystack, 'existingLedger'), 'ledger insert must dedupe by reference inside the transaction')
check(has(paystack, 'reconcileRecentPaystackTransactions'), 'daily reconciliation helper missing')
check(has(paystack, 'payment.reconciliation_mismatch'), 'reconciliation mismatches must be audit-logged')
check(has(paystack, 'sendEmail'), 'verified payments must send a receipt email attempt')
check(has(read('app/api/cron/deadline-alerts/route.ts'), 'reconcileRecentPaystackTransactions'), 'daily cron must run reconciliation')
check(has(read('app/api/cron/deadline-alerts/route.ts'), 'pruneExpiredIdempotencyKeys'), 'daily cron must prune expired idempotency keys')
check(has(read('app/api/admin/tickets/[id]/receipt/route.ts'), 'paymentReceipts'), 'receipt route must record one receipt per payment')

// --- tracking page ---
const track = read('app/track/page.tsx')
check(has(track, '120_000'), 'return page must poll for up to 2 minutes')
check(has(track, 'check back on your tracking page'), 'return page must show the confirmed-while-pending fallback wording')
check(has(track, "result.paymentStatus === 'pending'"), 'tracking page must show pending state from the DB')
check(has(track, 'idempotencyHeaders(payKeyRef.current)'), 'Pay now must send an Idempotency-Key')
check(has(read('app/api/ticket/route.ts'), 'paymentStatus'), 'ticket API must expose the latest payment status')

// --- client keys on forms ---
for (const [rel, needle] of [
  ['app/intake/provider.tsx', 'submitKeyRef'],
  ['components/admin/tickets-workspace.tsx', 'noteKeyRef'],
  ['components/admin/tickets-workspace.tsx', 'paymentKeyRef'],
  ['components/admin/payments-panel.tsx', 'refundKeysRef'],
  ['components/admin/payouts-panel.tsx', 'payoutKeysRef'],
  ['components/admin/momo-batch.tsx', 'receiptKeyRef'],
]) {
  check(has(read(rel), needle), `${rel}: missing per-form idempotency key (${needle})`)
}
check(has(read('components/admin/exports-panel.tsx'), 'setExporting(true)'), 'exports must disable while preparing')
check(has(read('components/admin/tickets-workspace.tsx'), 'disabled={busy} onChange={(event) => { const file = event.target.files?.[0]'), 'ticket attachment input must disable while busy')

// --- SQL + schema ---
for (const rel of ['supabase_setup.sql', 'supabase_merged.sql']) {
  const sql = read(rel)
  check(has(sql, '25 (Stage G slice)'), `${rel}: §26 must follow the §25 slices`)
  const s26 = sql.slice(sql.indexOf('-- 26 (Group 1 slice)'))
  check(s26.length > 500, `${rel}: §26 slice missing`)
  for (const needle of [
    'create table if not exists public.idempotency_keys',
    'idempotency_keys_uniq',
    'submissions_idempotency_uniq',
    'payments_reference_uniq',
    'paystack_one_pending_uniq',
    'create table if not exists public.payment_receipts',
    "insert into public.schema_migrations (section) values ('26')",
  ]) {
    check(has(s26, needle), `${rel}: §26 missing ${needle}`)
  }
}
const schema = read('lib/db/schema.ts')
check(has(schema, "pgTable('idempotency_keys'"), 'schema missing idempotency_keys')
check(has(schema, "pgTable('payment_receipts'"), 'schema missing payment_receipts')
check(has(schema, "idempotencyKey: varchar('idempotency_key'"), 'schema missing submissions.idempotency_key')
check(existsSync(join(root, 'content/manual/owner/double-actions-payments.md')), 'owner manual Group 1 page missing')

if (failures.length) {
  console.error(`\nGroup 1 checks failed (${failures.length}):`)
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log('Group 1 checks passed: idempotency keys + replay store, locked payment recording, reference reuse, receipt records, daily reconciliation, §26 SQL.')
