#!/usr/bin/env node
/**
 * Group 4 checks (run via `npm run test:group4`):
 *  - executed client error mapping (raw DB/provider text never reaches the
 *    UI; reference ids pass through only when well-formed), Turnstile
 *    pass-through when unconfigured, and request-reference format;
 *  - source wiring: toast + error pages, mapped server errors, pooled DB,
 *    public rate limits + bot check, realtime only in chat/dashboards,
 *    cached public config, §29 indexes, local-only load scripts.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const read = (rel) => readFileSync(join(root, rel), 'utf8')
const failures = []
const check = (cond, message) => { if (!cond) failures.push(message) }
const has = (text, needle) => text.includes(needle)

const { friendlyApiError, friendlyErrorText } = await import('../lib/api-error.ts')
const { verifyTurnstile, turnstileConfigured } = await import('../lib/turnstile.ts')

const sqlErr = friendlyApiError({ error: 'relation "submissions" does not exist at column x' }, 'Something went wrong. Please try again.')
check(sqlErr.message === 'Something went wrong. Please try again.', 'raw database text must be replaced by the fallback')
check(friendlyApiError({ error: 'password authentication failed for user "postgres"' }, 'Fallback.').message === 'Fallback.', 'credential errors must be replaced')
check(friendlyApiError({ error: 'We could not save your brief.' }, 'Fallback.').message === 'We could not save your brief.', 'plain server sentences must pass through')
check(friendlyApiError({ error: 'x'.repeat(300) }, 'Fallback.').message === 'Fallback.', 'over-long error text must be replaced')
check(friendlyApiError(null, 'Fallback.').reference === undefined, 'missing payload carries no reference')
check(friendlyApiError({ error: 'Nope.', reference: 'a1b2c3d4' }, 'Fallback.').reference === 'a1b2c3d4', 'well-formed reference must pass through')
check(friendlyErrorText({ error: 'Nope.', reference: 'a1b2c3d4' }, 'Fallback.') === 'Nope. Reference: a1b2c3d4', 'friendly text must append "Reference: <id>"')
check(friendlyErrorText({ error: 'Error: boom at foo (/app/secret.ts:12:34)', reference: 'NO WAY!' }, 'Fallback.') === 'Fallback.', 'stack traces and malformed references must be dropped')

delete process.env.TURNSTILE_SECRET_KEY
check(turnstileConfigured() === false, 'turnstile must report unconfigured without env')
check((await verifyTurnstile('anything')) === true, 'turnstile must pass through when unconfigured (dev)')
check((await verifyTurnstile(null)) === true, 'turnstile pass-through must accept missing tokens when unconfigured')

// Server reference format via source (lib/api-errors imports next/server).
const apiErrors = read('lib/api-errors.ts')
check(has(apiErrors, 'randomBytes(4).toString(\'hex\')'), 'request references must be short random hex')
check(has(apiErrors, "headers: { 'x-request-id': reference }"), 'error responses must carry x-request-id')
check(has(apiErrors, 'We’re very busy right now'), 'busy response must use the friendly wording')

// --- error pages + toast ---
for (const rel of ['app/error.tsx', 'app/not-found.tsx', 'app/global-error.tsx']) {
  check(existsSync(join(root, rel)), `${rel} missing`)
}
check(has(read('app/error.tsx'), 'Something went wrong') && has(read('app/error.tsx'), 'Try again'), 'error page needs plain copy + retry')
check(has(read('app/not-found.tsx'), 'Page not found'), 'not-found page needs sentence-case heading')
check(has(read('app/layout.tsx'), 'ToastProvider'), 'layout must mount the toast provider')
check(has(read('components/toast.tsx'), 'Reference:'), 'toast must show the support reference')
check(has(read('app/track/page.tsx'), 'useToast'), 'tracking page must surface mapped errors via toast')

// --- mapped server errors (no raw provider text returned) ---
for (const rel of ['app/api/storage/upload/route.ts', 'app/api/ticket/download/route.ts', 'app/api/admin/payments/route.ts', 'app/api/cron/cleanup/route.ts']) {
  const src = read(rel)
  check(has(src, 'apiError('), `${rel}: must map errors through apiError`)
  check(!has(src, 'error: error.message'), `${rel}: must not return raw error.message`)
}

// --- load hardening ---
const pool = read('lib/db/index.ts')
check(has(pool, 'DB_POOL_MAX') && has(pool, 'idleTimeoutMillis'), 'DB pool must be small and env-tunable')
check(has(read('.env.example'), 'pooler.supabase.com'), '.env.example must document the pooled connection string')
check(!has(read('components/nexus-hud.tsx'), 'usePresence'), 'public HUD must not open realtime connections')
check(has(read('app/api/submissions/route.ts'), "consumeRateLimit(`intake:"), 'brief submission must be rate limited')
check(has(read('app/api/submissions/route.ts'), 'verifyTurnstile'), 'brief submission must run the bot check')
check(has(read('app/api/ticket/route.ts'), 'ticket-lookup:'), 'ticket lookup must be rate limited')
check(has(read('app/api/chat/session/route.ts'), 'chat-start:'), 'chat start must be rate limited')
check(has(read('app/api/chatbot/route.ts'), 'stale-while-revalidate'), 'public chatbot config must be cacheable')
check(has(read('app/api/testimonials/route.ts'), 'stale-while-revalidate'), 'public testimonials must be cacheable')
check(has(read('app/intake/dispatch/page.tsx'), 'TurnstileWidget'), 'intake dispatch must render the bot check')
check(has(read('app/intake/provider.tsx'), 'botToken'), 'intake submit must carry the bot token')

// --- load tests ---
const k6 = read('scripts/load/public-flows.js')
for (const needle of ['target: 100', 'target: 1000', 'target: 5000', 'localhost']) {
  check(has(k6, needle), `k6 script missing ${needle}`)
}
check(has(k6, 'ALLOW_NONLOCAL_LOAD'), 'k6 script must refuse non-local hosts by default')
check(existsSync(join(root, 'scripts/load/local-node-load.mjs')), 'node load fallback missing')

// --- SQL §29 ---
for (const rel of ['supabase_setup.sql', 'supabase_merged.sql']) {
  const sql = read(rel)
  const s29 = sql.slice(sql.indexOf('-- 29 (Group 4 slice)'))
  check(s29.length > 300, `${rel}: §29 slice missing`)
  for (const needle of ['submissions_ticket_norm_idx', 'submissions_status_created_idx', 'messages_conversation_created_idx', "values ('29')"]) {
    check(has(s29, needle), `${rel}: §29 missing ${needle}`)
  }
}
check(existsSync(join(root, 'content/manual/owner/errors-and-load.md')), 'owner manual Group 4 page missing')

if (failures.length) {
  console.error(`\nGroup 4 checks failed (${failures.length}):`)
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log('Group 4 checks passed: error mapping + references, toast/error pages, Turnstile pass-through, pooled DB, public limits, realtime scoping, §29 indexes, local load scripts.')
