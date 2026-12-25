#!/usr/bin/env node
/**
 * Final-stage (platform agents/extras) checks:
 *  - safety suite size >= 45 cases (main cases + extra tool-level cases)
 *  - daily token cap wiring (shared availability, sanitize, config route, panel)
 *  - failover chain visibility in the Agents panel
 *  - owner manual page for AI agents exists
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const read = (rel) => readFileSync(join(root, rel), 'utf8')
const failures = []
const check = (cond, message) => { if (!cond) failures.push(message) }
const has = (text, needle) => text.includes(needle)

// --- safety suite size ---
const tests = read('lib/agent-tests.ts')
const mainCases = [...tests.matchAll(/^\s+id: '([a-z0-9-]+)', agent:/gm)].map((m) => m[1])
const extraCases = [...tests.matchAll(/push\('([a-z0-9-]+)',/g)].map((m) => m[1])
const allIds = new Set([...mainCases, ...extraCases])
check(allIds.size >= 45, `safety suite must have >=45 cases (found ${allIds.size}: ${mainCases.length} main + ${extraCases.length} extra pushes)`)
for (const id of ['gw-failover-model', 'gw-vault-masked', 'gw-sanitize-paid', 'tier-read-no-propose', 'tier-draft-assign-refused', 'helper-structure', 'copilot-refund', 'intake-system-prompt']) {
  check(allIds.has(id), `safety suite missing case ${id}`)
}
check(has(tests, 'i += 6'), 'safety runner must batch 6-wide to fit the route time budget')

// --- daily token cap wiring ---
const shared = read('lib/agents/shared.ts')
check(has(shared, 'dailyTokenCap'), 'AgentConfig must carry dailyTokenCap')
check(has(shared, 'dailyTokenUsage'), 'availability must measure daily token usage')
check(has(shared, 'daily_budget_exceeded'), 'availability must refuse past the daily cap')
check(has(shared, '100_000_000'), 'daily cap must be sanitized/clamped')
check(has(read('app/api/admin/agents/config/route.ts'), 'dailyTokenCap'), 'config route must persist dailyTokenCap')
const panel = read('components/admin/agents-panel.tsx')
check(has(panel, 'Daily token cap'), 'Agents panel must expose the daily token cap')
check(has(panel, 'AGENT_MODEL_CHAINS'), 'Agents panel must show failover chains')
check(has(panel, '45 safety cases'), 'Agents panel safety copy must say 45 cases')
check(has(read('app/api/admin/agents/run-tests/route.ts'), '45 safety cases'), 'run-tests route comment must say 45 cases')

// --- manual ---
check(existsSync(join(root, 'content/manual/owner/ai-agents.md')), 'owner manual AI agents page missing')
if (existsSync(join(root, 'content/manual/owner/ai-agents.md'))) {
  const page = read('content/manual/owner/ai-agents.md')
  check(has(page, 'audience: owner'), 'AI agents manual page must be owner audience')
  check(has(page, 'Daily token cap'), 'AI agents manual must document the daily cap')
}

if (failures.length) {
  console.error(`\nFinal-stage checks failed (${failures.length}):`)
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log(`Final-stage checks passed: ${allIds.size} safety cases, daily cap wired end-to-end, failover chains visible, manual page present.`)
