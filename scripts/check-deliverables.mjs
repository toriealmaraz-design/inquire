#!/usr/bin/env node
/**
 * Deliverables flow checks (DB-free source/SQL assertions):
 *  - SQL §24 (table, dedupe index, review columns, private bucket) in both
 *    supabase_setup.sql and the merged paste file
 *  - status flow additions + In review board column
 *  - server enforcement: presign scope/caps/dedupe, content verification,
 *    submit/review permission rules (no self-approval, lane scoping),
 *    client download gating (contact match, approval gate, 15-min signed
 *    URLs, rate limit), retention settings + cleanup + storage health
 *  - no permanent public URLs in deliverable routes
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const read = (rel) => readFileSync(join(root, rel), 'utf8')
const failures = []
const check = (cond, message) => { if (!cond) failures.push(message) }
const has = (text, needle) => text.includes(needle)

// --- SQL §24 ---
for (const rel of ['supabase_setup.sql', 'supabase_merged.sql']) {
  const sql = read(rel)
  check(has(sql, 'create table if not exists public.deliverable_files'), `${rel}: missing deliverable_files table`)
  check(has(sql, 'deliverable_files_dedupe_idx'), `${rel}: missing checksum dedupe index`)
  check(has(sql, "values ('deliverables', 'deliverables', false)"), `${rel}: deliverables bucket must be private`)
  check(has(sql, 'add column if not exists submitted_at'), `${rel}: missing review columns on submissions`)
  check(has(sql, "values ('24')"), `${rel}: missing schema_migrations row 24`)
}
const schema = read('lib/db/schema.ts')
check(has(schema, "pgTable('deliverable_files'"), 'Drizzle schema missing deliverable_files')
check(has(schema, "integer('review_round')"), 'submissions.review_round missing in schema')

// --- statuses + board ---
const status = read('lib/ticket-status.ts')
for (const s of ["'In review'", "'Changes Requested'", "'Approved'"]) check(has(status, s), `ticket-status missing ${s}`)
check(has(status, "id: 'review'"), 'board column review missing')
check(has(status, "return 'review'"), 'boardColumnFor must route In review tickets to the review column')

// --- presign / complete ---
const presign = read('app/api/admin/tickets/[id]/deliverables/presign/route.ts')
check(has(presign, "guard('update_assigned_ticket')"), 'presign must use guard(update_assigned_ticket)')
check(has(presign, 'expectedFamily'), 'presign must enforce the deliverable type allowlist')
check(has(presign, 'already attached to this ticket (same checksum)'), 'presign must dedupe by checksum')
check(has(presign, 'maxTicketBytes'), 'presign must enforce the per-ticket total cap')
check(!has(presign, 'getPublicUrl'), 'presign must not hand out permanent public URLs')
check(has(read('lib/storage/r2.ts'), 'createSignedUploadUrl'), 'Supabase-mode deliverable uploads must use signed upload URLs/tokens (private bucket)')
const complete = read('app/api/admin/tickets/[id]/deliverables/complete/route.ts')
check(has(complete, 'statStoredObject'), 'complete must verify the stored object size')
check(has(complete, 'verifyFileContent'), 'complete must verify content by magic bytes')
check(has(complete, "status: 'rejected'"), 'mismatched content must be rejected and removed')

// --- review flow ---
const review = read('app/api/admin/tickets/[id]/review/route.ts')
check(has(review, 'Only the assigned specialist can submit'), 'submit must be assigned-specialist-only')
check(has(review, 'missingQaChecks'), 'submit must respect the QA gate')
check(has(review, 'You cannot approve your own submission'), 'approve must refuse self-approval')
check(has(review, 'canReviewTicket'), 'approve must enforce lane/owner review permission')
check(has(review, 'note required'), 'request_changes must require a note')
check(has(review, "status: 'Approved'"), 'approve must set Approved')
check(has(review, 'Confirm that each external link opens'), 'approve must require verified external links')
check(has(review, 'assertLinkOpens'), 'external link confirmation must use the SSRF-safe check')
const patch = read('app/api/admin/tickets/[id]/route.ts')
check(has(patch, 'Complete the quality-assurance checklist before delivery'), 'workspace PATCH must keep the QA delivery gate')
check(has(patch, 'Approve the submitted deliverables before marking'), 'PATCH delivery must require approval when deliverables exist')
check(has(patch, 'Submit for review” in the Deliverables panel'), 'PATCH must not shortcut the submit flow')

// --- client download + track gating ---
const clientDl = read('app/api/ticket/download/route.ts')
check(has(clientDl, 'contactKey(ticket.clientContact) !== contact'), 'client download must verify the brief contact')
check(has(clientDl, 'createDownloadUrl(file.storageKey, 900)'), 'client download must use 15-minute signed URLs')
check(has(clientDl, 'consumeRateLimit'), 'client download must be rate limited')
check(has(clientDl, "file.status !== 'approved'"), 'client download must require approved files')
const ticketRoute = read('app/api/ticket/route.ts')
check(has(ticketRoute, 'fileUrls: delivered ?'), 'public ticket route must not expose file URLs pre-delivery')
check(has(ticketRoute, 'deliverables'), 'public ticket route must expose the approved deliverables list')

// --- retention, health, UI ---
const cleanupLib = read('lib/storage/cleanup.ts')
check(has(cleanupLib, 'runDeliverableCleanup'), 'deliverable cleanup runner missing')
check(has(cleanupLib, "status: 'expired'"), 'expired files must be marked expired (manifest kept)')
check(has(read('app/api/cron/cleanup/route.ts'), 'runDeliverableCleanup'), 'weekly cron must run deliverable cleanup')
const healthRoute = read('app/api/admin/storage-health/route.ts')
check(has(healthRoute, "principal !== 'owner'"), 'storage health must be owner-only')
check(has(read('lib/storage/health.ts'), 'getStorageHealth'), 'storage health helper missing')
check(has(read('lib/storage/health.ts'), "pct >= 90 ? 'critical'"), 'storage health must warn at 70%/90%')
const ops = read('lib/operations.ts')
for (const key of ['maxDeliverableMb', 'maxTicketDeliverableMb', 'deliverableRetentionAfterSignoffDays', 'deliverableRetentionAfterApprovalDays', 'storageLimitGb']) {
  check(has(ops, key), `operations config missing ${key}`)
}
check(has(read('components/admin/deliverables-panel.tsx'), 'onDrop'), 'deliverables panel must support drag-and-drop')
check(has(read('components/admin/deliverables-panel.tsx'), 'Submit for review'), 'deliverables panel must have the submit action')

// --- manual ---
check(existsSync(join(root, 'content/manual/owner/deliverables.md')), 'owner manual deliverables page missing')

if (failures.length) {
  console.error(`\nDeliverables checks failed (${failures.length}):`)
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log('Deliverables checks passed: SQL §24, status flow + board, presign/verify/review enforcement, client download gating, retention + health wiring.')
