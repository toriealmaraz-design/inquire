#!/usr/bin/env node
/**
 * Group 2 checks (run via `npm run test:group2`):
 *  - executed email/contact normalisation, CSV formula neutralisation, and
 *    receipt-PDF accent rendering (José survives; unsupported glyphs -> ?);
 *  - source wiring: auth-id-only linking, generic rate-limited password
 *    reset with session revocation, self-service account deletion with
 *    blockers + data download, §27 SQL with duplicate reporting first.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const read = (rel) => readFileSync(join(root, rel), 'utf8')
const failures = []
const check = (cond, message) => { if (!cond) failures.push(message) }
const has = (text, needle) => text.includes(needle)

const { normalizeEmail, normalizeContact, isPlausibleEmail } = await import('../lib/email-normalize.ts')
const { neutraliseCsvCell } = await import('../lib/csv-safe.ts')
const { buildReceiptPdf } = await import('../lib/pdf.ts')

check(normalizeEmail('  User@Example.COM ') === 'user@example.com', 'normalizeEmail must trim and lowercase')
check(normalizeEmail(undefined) === '' && normalizeEmail(42) === '', 'normalizeEmail must reject non-strings')
check(isPlausibleEmail('a.b@c.co') === true && isPlausibleEmail('not-an-email') === false, 'isPlausibleEmail basic shapes')
check(normalizeContact('  USER@Example.com ') === 'user@example.com', 'email contacts must normalise')
check(normalizeContact(' 0244000000 ') === '0244000000', 'phone contacts must keep their format')

check(neutraliseCsvCell('=2+5') === "'=2+5", 'formula cells starting with = must be neutralised')
check(neutraliseCsvCell('+cmd') === "'+cmd", 'formula cells starting with + must be neutralised')
check(neutraliseCsvCell('-cmd') === "'-cmd", 'formula cells starting with - must be neutralised')
check(neutraliseCsvCell('@SUM(A1)') === "'@SUM(A1)", 'formula cells starting with @ must be neutralised')
check(neutraliseCsvCell('  =cmd') === "'  =cmd", 'formula cells after spaces must be neutralised')
check(neutraliseCsvCell(-5) === '-5', 'numeric cells must never be prefixed')
check(neutraliseCsvCell('José') === 'José', 'unicode text cells must pass through unchanged')
check(neutraliseCsvCell(null) === '', 'null cells render empty')

const pdfText = new TextDecoder('latin1').decode(buildReceiptPdf({
  businessName: 'Gemini Nexus', ticketId: 'AC-2610-001', clientCode: 'CL-TEST',
  service: 'José Études — proofreading', lane: 'Academic', amountGhs: 250,
  paymentMethod: 'Mobile Money', paidAt: '2026-12-08T10:00:00Z',
}))
check(pdfText.includes('José') && pdfText.includes('Études'), 'receipt PDF must render accented service text')
check(pdfText.includes('/WinAnsiEncoding'), 'receipt PDF must declare WinAnsi encoding')
const emojiPdf = new TextDecoder('latin1').decode(buildReceiptPdf({
  businessName: 'Gemini Nexus', ticketId: 'AC-2610-002', clientCode: 'CL-TEST',
  service: 'Art 🎨', lane: 'Media', amountGhs: 10, paidAt: '2026-12-08T10:00:00Z',
}))
check(emojiPdf.includes('Art ?'), 'unsupported glyphs must degrade to ? instead of breaking the PDF')

// --- identity linking ---
const auth = read('lib/auth.ts')
check(has(auth, 'where(eq(users.authId, user.id))'), 'account lookup must be by auth id')
check(!has(auth, 'eq(users.email, email)'), 'account lookup must never fall back to email')
check(!has(auth, 'updates.name'), 'provider name must not overwrite the stored name on later sign-ins')
check(has(auth, 'normalizeEmail(user.email)'), 'auth email must be normalised on load')
check(has(auth, "status === 'deleted'"), 'deleted accounts must not resolve to a session user')

// --- password reset ---
const signin = read('app/auth/signin/page.tsx')
check(!has(signin, 'signInWithOtp'), 'sign-in OTP link sender must be gone (reset flow replaces it)')
check(has(signin, '/api/auth/reset-request'), 'sign-in screen must request resets through the generic endpoint')
check(!has(signin, 'setError(error.message)'), 'sign-in screen must not surface raw provider errors')
check(!has(signin, "provider: 'apple'"), 'no Apple sign-in may be added')
const resetRequest = read('app/api/auth/reset-request/route.ts')
check(has(resetRequest, 'return generic'), 'reset request must answer generically for every plausible outcome')
check(has(resetRequest, 'consumeRateLimit'), 'reset requests must be rate limited')
check(has(resetRequest, 'resetPasswordForEmail'), 'reset request must trigger the Supabase reset email')
const resetLanding = read('app/auth/reset/route.ts')
check(has(resetLanding, 'verifyOtp'), 'reset landing must verify token_hash server-side (any browser)')
check(has(resetLanding, 'exchangeCodeForSession'), 'reset landing must keep the same-browser code fallback')
check(has(read('app/auth/set-password/page.tsx'), 'updateUser({ password })'), 'set-password page must update the password')
const resetComplete = read('app/api/auth/reset-complete/route.ts')
check(has(resetComplete, "admin.signOut(session.access_token, 'global')"), 'reset completion must end all other sessions')

// --- account deletion ---
const delRoute = read('app/api/account/delete/route.ts')
check(has(delRoute, 'openTickets'), 'deletion preflight must count open tickets')
check(has(delRoute, 'unpaidGhs'), 'deletion preflight must total unpaid earnings')
check(has(delRoute, "status: 'deleted'"), 'deletion must tombstone the account row')
check(has(delRoute, "email: `deleted-${user.id}@deleted.invalid`"), 'deletion must anonymize the stored email')
check(has(delRoute, 'admin.deleteUser'), 'deletion must remove the auth identity where configured')
check(has(read('app/api/account/export/route.ts'), 'gemini-nexus-my-data.json'), 'data download endpoint missing')
check(has(read('app/dashboard/account/page.tsx'), 'AccountDeletePanel'), 'in-app account page missing')
check(has(read('app/dashboard/signout-button.tsx'), '/dashboard/account'), 'dashboard must link to account/data')

// --- normalisation wiring + CSV/PDF writers ---
check(has(read('app/api/submissions/route.ts'), 'normalizeContact(clean(body.clientContact'), 'brief contacts must normalise emails on save')
check(has(read('lib/report-range.ts'), 'neutraliseCsvCell'), 'report CSV writer must neutralise formulas')
check(has(read('lib/exports.ts'), 'neutraliseCsvCell'), 'export CSV writer must neutralise formulas')
check(has(read('lib/pdf.ts'), 'WinAnsiEncoding'), 'receipt PDF must use WinAnsi')

// --- SQL §27 ---
for (const rel of ['supabase_setup.sql', 'supabase_merged.sql']) {
  const sql = read(rel)
  const i26 = sql.indexOf('-- 26 (Group 1 slice)')
  const s27 = sql.slice(sql.indexOf('-- 27 (Group 2 slice)'))
  check(i26 >= 0 && s27.length > 500, `${rel}: §27 slice missing or misordered`)
  const report = s27.indexOf('Report 1')
  const update = s27.indexOf('update public.users')
  const index = s27.indexOf('users_email_lower_uniq')
  check(report >= 0 && update > report && index > update, `${rel}: §27 must report duplicates before updating/indexing`)
  check(has(s27, 'anonymized_at'), `${rel}: §27 missing anonymized_at`)
  check(has(s27, "values ('27')"), `${rel}: §27 missing schema_migrations marker`)
}
check(has(read('lib/db/schema.ts'), "anonymizedAt: timestamp('anonymized_at'"), 'schema missing users.anonymized_at')
check(existsSync(join(root, 'content/manual/owner/identity-text.md')), 'owner manual Group 2 page missing')

if (failures.length) {
  console.error(`\nGroup 2 checks failed (${failures.length}):`)
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log('Group 2 checks passed: email normalisation, auth-id linking, CSV/PDF text safety, generic reset flow + session revocation, deletion blockers + download, §27 SQL.')
