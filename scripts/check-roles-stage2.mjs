#!/usr/bin/env node
/**
 * Stage 2 checks (DB-free source/SQL assertions):
 *  - SQL §23 tables, RLS, seeded rules, migration row; Drizzle schema parity
 *  - editor invariants in lib/roles-admin (critical→Owner, community deny
 *    list, rank protection, AAL2 gate, owner-only editor gate)
 *  - route wiring (grants/assignments/user-grants/rollback restrictions,
 *    no-self-approval + rank checks on promotion decisions)
 *  - promotion engine (rules as data, dispute window, probation gates,
 *    demotion floor, cron route + schedule)
 *  - role-usage lint still passes (run separately: npm run check:roles)
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const read = (rel) => readFileSync(join(root, rel), 'utf8')
const failures = []
const check = (cond, message) => { if (!cond) failures.push(message) }
const has = (text, needle) => text.includes(needle)

// --- SQL §23 ---
const sql = read('supabase_setup.sql')
const sql23 = sql.slice(sql.indexOf('-- 23. Stage 2'))
check(sql23.length > 800, 'SQL section 23 missing or truncated')
for (const table of ['promotion_rules', 'promotion_snapshots', 'promotion_cases']) {
  check(has(sql23, `create table if not exists public.${table}`), `SQL 23 missing table ${table}`)
  check(has(sql23, `create policy ${table}_select_staff`), `SQL 23 missing RLS policy for ${table}`)
}
for (const key of ['dispute_days', 'probation_days', 'eligible_limit', 'min_paid_jobs', 'min_earned_ghs', 'min_avg_rating', 'max_integrity_flags_90d', 'probation_max_complaints', 'probation_max_integrity', 'demote_below_paid_jobs']) {
  check(has(sql23, `'${key}'`), `SQL 23 missing seeded rule ${key}`)
}
check(has(sql23, "'23'"), 'SQL 23 must record schema_migrations row 23')
check(has(sql23, 'promotion_cases_open_idx'), 'SQL 23 must prevent duplicate open cases per user+role')

const schema = read('lib/db/schema.ts')
for (const table of ['promotion_rules', 'promotion_snapshots', 'promotion_cases']) {
  check(has(schema, `pgTable('${table}'`), `Drizzle schema missing ${table}`)
}

// --- roles-admin invariants (source) ---
const admin = read('lib/roles-admin.ts')
check(has(admin, "input.capabilityRisk === 'critical' && input.roleKey !== 'owner'"), 'critical caps must be Owner-role-only in validateGrant')
check(has(admin, 'COMMUNITY_DENY_CAPS'), 'community deny list must exist')
for (const cap of ['clients.reveal', 'exports.run', 'money.payouts']) {
  check(has(admin, `'${cap}'`), `community deny list must include ${cap}`)
}
check(has(admin, 'targetRank < actorRank'), 'rank protection helper must require target below actor rank')
check(has(admin, 'getAuthenticatorAssuranceLevel'), 'editor mutations must check MFA assurance level')
check(has(admin, 'mfa_enrolment_required'), 'critical mutations must require factor enrolment')
check(has(admin, "allowed.principal !== 'owner'"), 'role editor must be owner-only')
check(has(admin, "hasGranular(perms, 'settings.roles')"), 'editor must require settings.roles when engine on')
check(has(admin, 'recordPolicyVersion'), 'mutations must record policy versions')

// --- editor routes ---
const grantsRoute = read('app/api/admin/roles/grants/route.ts')
check(has(grantsRoute, 'The Owner role must always retain every critical capability'), 'grants route must protect owner critical set')
check(has(grantsRoute, "factorRequired: true"), 'critical grants must require AAL2 factor')
check(has(grantsRoute, 'validateGrant'), 'grants route must run validateGrant')
const assignRoute = read('app/api/admin/roles/assignments/route.ts')
check(has(assignRoute, 'canAssignRole'), 'assignments must enforce rank protection')
check(has(assignRoute, 'Cannot remove the last active Owner'), 'assignments must enforce last-Owner protection')
check(has(assignRoute, 'remove your own assignment'), 'assignments must block self-removal')
check(has(assignRoute, "source: 'appointed'"), 'editor assignments must be appointed-only (earned flows via promotions)')
const tempRoute = read('app/api/admin/roles/user-grants/route.ts')
check(has(tempRoute, 'Temporary grants cannot include'), 'temp grants must refuse high/critical (ceiling at write time)')
check(has(tempRoute, 'grant permissions to yourself'), 'temp grants must refuse self-grants')
const rollbackRoute = read('app/api/admin/roles/rollback/route.ts')
check(has(rollbackRoute, 'factorRequired: true'), 'rollback must require AAL2 factor')
check(has(rollbackRoute, 'recordPolicyVersion'), 'rollback must record a new policy version')
const rolePatch = read('app/api/admin/roles/[key]/route.ts')
check(has(rolePatch, 'The Owner role cannot be deactivated'), 'owner role deactivation must be blocked')

// --- promotions engine ---
const promoLib = read('lib/promotions.ts')
for (const key of ['dispute_days', 'probation_days', 'min_paid_jobs', 'min_avg_rating', 'demote_below_paid_jobs']) {
  check(has(promoLib, key), `promotion defaults must include ${key}`)
}
check(has(promoLib, 'export function evaluateGates'), 'quality gates must be a pure exported evaluator')
check(has(promoLib, 'disputeUntil'), 'snapshots must carry a dispute window')
check(has(promoLib, "source: 'earned'"), 'approvals must create earned assignments')
check(has(promoLib, "status: 'probation'"), 'approvals must start probation')
check(has(promoLib, 'evaluateProbation'), 'probation endings must be gate-evaluated')
check(has(promoLib, 'demote_below_paid_jobs'), 'demotion floor must be evaluated at finalize')
check(has(promoLib, 'runPromotionMaintenance'), 'daily maintenance entry point must exist')
const promoDecision = read('app/api/admin/promotions/[id]/route.ts')
check(has(promoDecision, 'cannot approve your own promotion'), 'decisions must refuse self-approval')
check(has(promoDecision, 'actorRank <= targetRole.rank'), 'decisions must enforce rank protection')
check(has(promoDecision, 'applications.review'), 'decisions must require applications.review when engine on')
const promoRoute = read('app/api/admin/promotions/route.ts')
check(has(promoRoute, 'updatePromotionRule'), 'rules endpoint must persist rule edits as data')
const cron = read('app/api/cron/promotions/route.ts')
check(has(cron, 'CRON_SECRET'), 'promotions cron must require CRON_SECRET')
check(has(cron, 'runPromotionMaintenance'), 'promotions cron must run maintenance')
const vercel = JSON.parse(read('vercel.json'))
check((vercel.crons || []).some((c) => c.path === '/api/cron/promotions'), 'vercel.json must schedule /api/cron/promotions')

// --- nominate hook ---
const nominate = read('app/api/admin/people/[id]/nominate/route.ts')
check(has(nominate, 'ensureNominationCase'), 'Stage 0 nomination must open a promotion case')

if (failures.length) {
  console.error(`\nStage 2 checks failed (${failures.length}):`)
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log('Stage 2 role checks passed: SQL §23 + schema, editor invariants (critical/ceiling/rank/AAL2), promotion engine wiring, cron schedule.')
