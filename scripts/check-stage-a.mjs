#!/usr/bin/env node
/**
 * Stage A checks (`npm run test:session`):
 *  - return-address validation rejects off-site targets
 *  - signed idle policy round-trips, rejects tampering/expiry, and caps at 7 days
 *  - role tiers keep 30-minute defaults unless "Stay signed in" opts in
 *  - homepage/sign-in auto-land once per browser session, never on Back/forward
 *  - middleware enforces the policy and clears cookies on expiry
 *  - Owner-only settings for session timeouts
 *  - Supabase cookies are Secure in production and host-only
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

process.env.SESSION_POLICY_SECRET = 'test-only-session-policy-secret'
const ROOT = process.cwd()
const failures = []
const check = (cond, message) => { if (!cond) failures.push(message) }
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8')

const { safePath } = await import('../lib/safe-path.ts')
const { signPolicy, verifyPolicy, idleMinutesForTier, DEFAULT_IDLE_MINUTES, MAX_IDLE_MINUTES } = await import('../lib/session-policy.ts')

// --- open redirect protection ---
for (const bad of ['https://evil.example', 'http://evil.example', '//evil.example', '/\\evil.example', '\\\\evil.example', 'javascript:alert(1)', ' /dashboard', '/dash\nboard', '/\tdash']) {
  check(safePath(bad, '/safe') === '/safe', `safePath must reject ${JSON.stringify(bad)}`)
}
for (const good of ['/', '/dashboard', '/dashboard/tickets?tab=open#top', '/agent/dashboard']) {
  check(safePath(good, '/safe') === good, `safePath must allow ${JSON.stringify(good)}`)
}

// --- signed policy ---
const signed = await signPolicy(180)
check(typeof signed === 'string' && signed.startsWith('v1.'), 'signPolicy must return a v1 signed value')
check(await verifyPolicy(signed) === 180, 'verifyPolicy must return the signed minutes')
const tampered = signed.slice(0, -1) + (signed.endsWith('A') ? 'B' : 'A')
check(await verifyPolicy(tampered) === null, 'tampered signature must be rejected')
check(await verifyPolicy(await signPolicy(60, Date.now() - 2 * 60 * 60 * 1000)) === null, 'expired policy must be rejected')
check(await verifyPolicy(await signPolicy(MAX_IDLE_MINUTES * 5)) === MAX_IDLE_MINUTES, 'policy must cap at 7 days')
check(await verifyPolicy('not-a-cookie') === null, 'garbage policy must be rejected')
check(await verifyPolicy(null) === null, 'missing policy must be rejected')

// --- role tiers ---
const settings = { idleTimeoutMinutes: 30, specialistIdleMinutes: 7 * 24 * 60, agentIdleMinutes: 3 * 24 * 60 }
check(idleMinutesForTier('owner', settings, true) === 30, 'Owner stays at the configured default')
check(idleMinutesForTier('admin', settings, true) === 30, 'Admin stays at the configured default')
check(idleMinutesForTier('specialist', settings, false) === DEFAULT_IDLE_MINUTES, 'specialist without opt-in stays at 30')
check(idleMinutesForTier('specialist', settings, true) === 7 * 24 * 60, 'specialist opt-in uses the Owner value')
check(idleMinutesForTier('agent', settings, false) === DEFAULT_IDLE_MINUTES, 'agent without opt-in stays at 30')
check(idleMinutesForTier('agent', settings, true) === 3 * 24 * 60, 'agent opt-in uses the Owner value')

// --- middleware ---
const middleware = read('lib/supabase/middleware.ts')
check(/verifyPolicy/.test(middleware), 'middleware must verify the signed policy')
check(/MAX_IDLE_MINUTES \* 60 \* 2/.test(middleware), 'activity cookie must outlive the longest policy')
check(/now - last > timeoutMs/.test(middleware), 'idle check must use the policy timeout')
check(/last > now \+ 60_000/.test(middleware), 'future-dated activity cookies must be rejected')
check(/sessionExpired\(request, supabaseResponse\)/.test(middleware), 'expiry must carry the signOut cookie deletions')
check(/request\.nextUrl\.search/.test(middleware), 'expiry redirect must preserve the query string')
check(!/maxAge: IDLE_TIMEOUT_MS \/ 1000/.test(middleware), 'activity cookie must not expire before the idle check')
check(/Two-factor verification required/.test(middleware), 'MFA (AAL2) guard must remain')

// --- landing ---
const home = read('app/page.tsx')
check(/<SessionLanding \/>/.test(home), 'homepage must mount SessionLanding')
const signin = read('app/auth/signin/page.tsx')
check(/<SessionLanding redirectTo=\{redirectTo\}/.test(signin), 'sign-in must mount SessionLanding')
check(/from '@\/lib\/safe-path'/.test(signin), 'sign-in must use the shared safePath')
check(!/window\.location\.assign\(redirectTo\)/.test(signin), 'sign-in must not push a history entry')
check(/router\.replace\(target\)/.test(signin), 'sign-in must replace to the landing page')
check(/Your session ended after a period of inactivity\. Sign in to continue\./.test(signin), 'expired message must be plain and generic')
check(/Stay signed in on this device/.test(signin), 'sign-in must offer "Stay signed in"')
const landing = read('components/session-landing.tsx')
check(/gn_landed/.test(landing), 'auto-land must use a session cookie')
check(/back_forward/.test(landing), 'auto-land must skip Back/forward navigations')
check(/sameSiteReferrer/.test(landing), 'auto-land must skip same-site referrers')
check(/router\.replace\(body\.path\)/.test(landing), 'auto-land must use router.replace')
check(/getSession\(\)/.test(landing), 'auto-land must check the local session first')
check(/export async function GET/.test(read('app/api/auth/landing/route.ts')), 'landing endpoint must exist')
check(/signPolicy/.test(read('app/api/auth/landing/route.ts')), 'landing endpoint must issue the policy cookie')
check(/idleMinutesForTier/.test(read('app/auth/continue/route.ts')), 'OAuth continue must issue the policy cookie')

// --- owner-only settings ---
const settingsApi = read('app/api/admin/settings/route.ts')
check(/allowed\.principal !== 'owner'/.test(settingsApi), 'idle settings must be Owner-only')
const panel = read('components/admin/settings-panel.tsx')
check(/Session timeouts/.test(panel), 'settings panel must show session timeouts')
check(/Security tradeoff/.test(panel), 'settings panel must explain the security tradeoff')

// --- cookie hardening ---
const cookieOptions = read('lib/supabase/cookie-options.ts')
check(/secure: process\.env\.NODE_ENV === 'production'/.test(cookieOptions), 'Supabase cookies must be Secure in production')
check(/sameSite: 'lax'/.test(cookieOptions), 'Supabase cookies must be SameSite=Lax')
check(/path: '\/'/.test(cookieOptions), 'Supabase cookies must be scoped to /')
check(!/domain:/.test(cookieOptions), 'Supabase cookies must stay host-only (no Domain)')
check(/cookieOptions: SUPABASE_COOKIE_OPTIONS/.test(read('lib/supabase/server.ts')), 'server client must use hardened cookie options')
check(/cookieOptions: SUPABASE_COOKIE_OPTIONS/.test(read('lib/supabase/client.ts')), 'browser client must use hardened cookie options')

if (failures.length) {
  console.error(`\nStage A checks failed (${failures.length}):`)
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log('Stage A checks passed: safe return paths, signed idle policy, role-aware landing once per session, expiry cleanup, owner-only timeout settings, hardened cookies.')
