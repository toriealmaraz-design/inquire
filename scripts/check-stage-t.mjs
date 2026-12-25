#!/usr/bin/env node
/**
 * Stage T checks (`npm run test:quiet`):
 *  - production builds strip console output and ship no browser source maps
 *  - no third-party analytics/fonts are loaded from the layout
 *  - no fixed-interval polling survives on the bell/role watcher; other
 *    timers pause when hidden
 *  - decorative cursor/background/transition are gated off staff, touch and
 *    reduced-motion
 *  - logs are generic (scope + code), never messages/stacks
 *  - retention cleanup and first-party-only growth tracking are wired
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const ROOT = process.cwd()
const failures = []
const check = (cond, message) => { if (!cond) failures.push(message) }
const read = (rel) => readFileSync(join(ROOT, rel), 'utf8')

// --- build config ---
const nextConfig = read('next.config.mjs')
check(/removeConsole/.test(nextConfig), 'next.config must strip console output in production')
check(/exclude:\s*\[\s*'error'\s*\]/.test(nextConfig), 'removeConsole must keep error only')
check(/productionBrowserSourceMaps:\s*false/.test(nextConfig), 'browser source maps must be disabled')
check(/poweredByHeader:\s*false/.test(nextConfig), 'x-powered-by header must be disabled')

// --- first-party only ---
const layout = read('app/layout.tsx')
check(!/@vercel\/analytics/.test(layout), 'layout must not load @vercel/analytics')
check(!/fonts\.googleapis|fonts\.gstatic/.test(layout), 'layout must not load Google Fonts')
check(!/<Analytics/.test(layout), 'layout must not render a third-party Analytics component')
check(/\['log','info','debug'\]/.test(layout), 'layout must silence vendor log/info/debug in production')
const weekly = read('components/admin/weekly-snapshot.tsx')
check(!/IBM Plex Mono/.test(weekly), 'no third-party font should be referenced')

// --- polling ---
const bell = read('components/notification-bell.tsx')
check(!/setInterval/.test(bell), 'notification bell must not use a fixed interval')
check(/visibilitychange/.test(bell) && /addEventListener\('focus'/.test(bell), 'bell must refresh on focus/visibility')
check(/60_000/.test(bell), 'bell background refresh must be throttled to >= 60s')
const watcher = read('components/role-watcher.tsx')
check(!/setInterval/.test(watcher), 'role watcher must not use a fixed interval')
check(/visibilitychange/.test(watcher) && /addEventListener\('focus'/.test(watcher), 'role watcher must check on focus/visibility')
const leaderboard = read('components/referral-leaderboard.tsx')
check(/document\.visibilityState === 'visible'/.test(leaderboard), 'leaderboard must pause when hidden')
const chat = read('app/chat/page.tsx')
check(/document\.visibilityState !== 'visible'/.test(chat), 'chat nudge must pause when hidden')

// --- visual gating ---
const cursor = read('components/visual/dot-ring-cursor.tsx')
for (const token of ['prefers-reduced-motion', 'pointer: coarse', '/admin']) {
  check(cursor.includes(token), `custom cursor must gate on ${token}`)
}
const soffit = read('components/visual/soffit-background.tsx')
check(/isDashboardPath/.test(soffit), 'animated background must be off staff surfaces')
check(/prefers-reduced-motion/.test(soffit) && /pointer: coarse/.test(soffit), 'animated background must respect touch + reduced motion')
const veil = read('components/visual/page-transition.tsx')
check(/isDashboardPath/.test(veil), 'page transition must be off staff surfaces')
check(/prefers-reduced-motion/.test(veil) && /pointer: coarse/.test(veil), 'page transition must respect touch + reduced motion')

// --- generic logging ---
check(existsSync(join(ROOT, 'lib/log.ts')), 'lib/log.ts must exist')
const log = read('lib/log.ts')
check(/errorCode/.test(log), 'log helper must emit a coarse code')
check(!/\.message|\.stack/.test(log), 'log helper must not read message/stack')
const apiErrors = read('lib/api-errors.ts')
check(!/causeDetail|\.message\s*:/.test(apiErrors), 'API error logging must not include messages')
check(/causeCode/.test(apiErrors), 'API errors must log a coarse code only')
check(/x-request-id/.test(apiErrors) && /reference/.test(apiErrors), 'API errors must return a request reference')

// No remaining `console.error('x', someError)` calls anywhere in app/lib/components.
const offenders = []
for (const dir of ['app', 'lib', 'components']) {
  const { readdirSync, statSync } = await import('node:fs')
  const walk = (d) => {
    for (const entry of readdirSync(d)) {
      const full = join(d, entry)
      if (statSync(full).isDirectory()) walk(full)
      else if (/\.(ts|tsx)$/.test(entry)) {
        const src = readFileSync(full, 'utf8')
        if (/console\.error\([^)\n]*,\s*[A-Za-z_$][\w$]*\s*\)/.test(src)) offenders.push(full)
      }
    }
  }
  walk(join(ROOT, dir))
}
check(offenders.length === 0, `error objects still logged in: ${offenders.map((f) => f.replace(ROOT + '/', '')).join(', ')}`)

// --- retention + privacy ---
const cleanup = read('app/api/cron/cleanup/route.ts')
check(/delete from public\.auth_rate_limits/.test(cleanup), 'cleanup must prune old rate-limit rows')
check(/delete from public\.audit_logs/.test(cleanup), 'cleanup must prune old audit rows')
check(/delete from public\.agent_runs/.test(cleanup), 'cleanup must prune old agent runs')
const growth = read('components/growth-tracker.tsx')
check(/sendBeacon\('\/api\/growth\/event'/.test(growth), 'growth tracking must be first-party')
check(!/google-analytics|facebook|fbq|mixpanel|segment/.test(growth), 'growth tracking must not use third parties')
const privacy = read('app/privacy/page.tsx')
check(/growth measurement/i.test(privacy), 'privacy policy must describe first-party growth measurement')
const intake = read('app/intake/dispatch/page.tsx')
check(/Privacy Policy/.test(intake) && /consent/.test(intake), 'intake must show a plain-language consent notice')

if (failures.length) {
  console.error(`\nStage T checks failed (${failures.length}):`)
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log('Stage T checks passed: quiet public pages (no interval polling, no third-party analytics/fonts), gated decoration, generic logs, no source maps, retention + private growth tracking.')
