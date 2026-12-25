#!/usr/bin/env node
/**
 * Lint: role checks must go through lib/authz (guard/can/principalOf helpers),
 * never direct `user.role === '…'` comparisons or legacy isAdmin/isLead/canChat
 * calls outside the auth plumbing. Fails the build on violations.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const ROOT = process.cwd()
const ALLOW = new Set([
  'lib/authz.ts',
  'lib/authz-server.ts',
  'lib/authz-db.ts',
  'lib/modes.ts',
  'lib/auth.ts',
  'lib/roles-seed.ts',
  'lib/roles-matrix.ts',
])

const PATTERNS = [
  { re: /\.(role)\s*(===|!==)\s*['"](super_admin|admin|academic_lead|it_graphics_lead|field_specialist|agent)['"]/, why: 'direct .role comparison — use principalOf/can/isOwnerRole/isAgentRole from lib/authz' },
  { re: /\brole\s*(===|!==)\s*['"](super_admin|admin|academic_lead|it_graphics_lead|field_specialist|agent)['"]/, why: 'role literal comparison — use authz helpers' },
  { re: /\b(user|me|target|actor|updated|before|person)\.role\s*(===|!==)\s*['"][a-z_]+['"]/, why: 'session/target user .role comparison — use principalOf/can from lib/authz' },
  { re: /\bisAdmin\s*\(|\bisLead\s*\(|\bcanChat\s*\(/, why: 'legacy role helper — use guard()/can() from lib/authz' },
]

function walk(dir, out) {
  for (const entry of readdirSync(dir)) {
    if (entry === 'node_modules' || entry === '.next' || entry === '.git') continue
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) walk(full, out)
    else if (/\.(ts|tsx)$/.test(entry)) out.push(full)
  }
}

const files = []
for (const root of ['app', 'components', 'lib']) walk(join(ROOT, root), files)

const violations = []
for (const file of files) {
  const rel = relative(ROOT, file).replaceAll('\\', '/')
  if (ALLOW.has(rel)) continue
  const lines = readFileSync(file, 'utf8').split('\n')
  lines.forEach((line, i) => {
    for (const { re, why } of PATTERNS) {
      if (re.test(line)) { violations.push(`${rel}:${i + 1} — ${why}\n    ${line.trim()}`); break }
    }
  })
}

if (violations.length) {
  console.error(`\nRole-usage lint failed (${violations.length}):\n`)
  for (const v of violations) console.error(`  ${v}`)
  console.error('\nRoute every role decision through lib/authz (guard/can/principalOf) instead.\n')
  process.exit(1)
}
console.log('Role-usage check passed.')
