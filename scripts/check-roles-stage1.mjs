#!/usr/bin/env node
/**
 * Stage 1 role-architecture checks (pure file/seed assertions — no DB needed):
 *  - seed integrity (unique keys, valid scopes, grant references)
 *  - hard invariants in the catalog (critical = Owner-only, earned ceiling,
 *    specialist/referrer scoping, finance refund cap, lane scoping)
 *  - old-vs-new matrix comparison: the only differences may be the three
 *    intentional Admin -> Owner-only removals
 *  - SQL section 22, Drizzle schema, resolver and guard wiring are present
 */
import { readFileSync } from 'node:fs'
import { join } from 'node:path'

const root = process.cwd()
const read = (rel) => readFileSync(join(root, rel), 'utf8')
const failures = []
const check = (cond, message) => { if (!cond) failures.push(message) }

function extractArray(text, name) {
  const at = text.indexOf(`export const ${name}`)
  if (at < 0) throw new Error(`Missing ${name} in roles-seed.ts`)
  const start = text.indexOf('= [', at) + 2
  const end = text.indexOf('\n]\n', start)
  if (end < 0) throw new Error(`Unterminated ${name} in roles-seed.ts`)
  return JSON.parse(text.slice(start, end + 2))
}

function extractStringMap(text, name, endMarker) {
  const at = text.indexOf(`export const ${name}`)
  if (at < 0) throw new Error(`Missing ${name} in roles-seed.ts`)
  const endIdx = endMarker ? text.indexOf(endMarker, at) : text.length
  const section = text.slice(at, endIdx < 0 ? text.length : endIdx)
  const out = {}
  for (const m of section.matchAll(/([A-Za-z_][\w]*)\s*:\s*\[([^\]]*)\]/g)) {
    out[m[1]] = [...m[2].matchAll(/'([^']+)'/g)].map((x) => x[1])
  }
  return out
}

const seedText = read('lib/roles-seed.ts')
const authzText = read('lib/authz.ts')
const caps = extractArray(seedText, 'CAPABILITY_SEED')
const seededRoles = extractArray(seedText, 'ROLE_SEED')
const grants = extractArray(seedText, 'ROLE_CAPABILITY_SEED')
const legacyCapMap = extractStringMap(seedText, 'LEGACY_CAP_MAP', 'LEGACY_GRANULAR_EXTRAS')
const legacyExtras = extractStringMap(seedText, 'LEGACY_GRANULAR_EXTRAS', 'INTENTIONAL_DIFFS')
const intentional = [...seedText.matchAll(/role: '([^']+)', capability: '([^']+)'/g)].map((m) => ({ role: m[1], capability: m[2] }))

const capByKey = new Map(caps.map((c) => [c.key, c]))
const roleByKey = new Map(seededRoles.map((r) => [r.key, r]))
const grantsByRole = new Map()
for (const g of grants) {
  if (!grantsByRole.has(g.role)) grantsByRole.set(g.role, [])
  grantsByRole.get(g.role).push(g)
}
const RISK = { low: 0, medium: 1, high: 2, critical: 3 }
const SCOPES = new Set(['own', 'assigned', 'lane', 'team', 'all', 'deny'])

// --- seed integrity ---
check(new Set(caps.map((c) => c.key)).size === caps.length, 'duplicate capability keys in seed')
check(new Set(seededRoles.map((r) => r.key)).size === seededRoles.length, 'duplicate role keys in seed')
check(new Set(grants.map((g) => `${g.role}:${g.capability}`)).size === grants.length, 'duplicate role/capability grants in seed')
for (const c of caps) {
  check(c.risk in RISK, `capability ${c.key} has unknown risk ${c.risk}`)
  check((c.risk === 'critical') === c.protected, `capability ${c.key}: protected flag must match critical risk`)
}
for (const g of grants) {
  check(roleByKey.has(g.role), `grant references unknown role ${g.role}`)
  check(capByKey.has(g.capability), `grant references unknown capability ${g.capability}`)
  check(SCOPES.has(g.scope), `grant ${g.role}/${g.capability} has unknown scope ${g.scope}`)
  if (capByKey.get(g.capability)?.risk === 'critical') {
    check(g.role === 'owner', `critical capability ${g.capability} granted to non-owner role ${g.role}`)
  }
}

// --- catalog invariants ---
const ownerCaps = new Set((grantsByRole.get('owner') || []).map((g) => g.capability))
check(ownerCaps.size === caps.length && caps.every((c) => ownerCaps.has(c.key)), 'owner must hold every capability')
const adminCaps = new Set((grantsByRole.get('admin') || []).map((g) => g.capability))
check(!caps.some((c) => c.risk === 'critical' && adminCaps.has(c.key)), 'admin must not hold critical capabilities')

for (const name of ['finance', 'support', 'marketing', 'auditor', 'trainee_specialist', 'community_admin']) {
  check(roleByKey.get(name)?.active === false, `template role ${name} must start inactive`)
}

// Earned/temporary ceiling (mirrors lib/authz-db): high/critical never applies.
function effectiveAfterCeiling(roleKey) {
  return (grantsByRole.get(roleKey) || [])
    .filter((g) => g.scope !== 'deny' && (RISK[capByKey.get(g.capability).risk] ?? 0) < 2)
    .map((g) => g.capability)
}
const earnedCommunity = effectiveAfterCeiling('community_admin')
check(!earnedCommunity.includes('applications.review'), 'earned ceiling must strip high-risk applications.review from community_admin')
check(earnedCommunity.includes('tickets.view'), 'earned ceiling should keep low-risk tickets.view for community_admin')
for (const g of grantsByRole.get('community_admin') || []) {
  check(!g.capability.startsWith('money.') && !g.capability.startsWith('settings.') && g.capability !== 'exports.run' && !g.capability.startsWith('users.') && !g.capability.startsWith('clients.'),
    `community_admin must not hold ${g.capability}`)
}

const specialist = grantsByRole.get('specialist') || []
check(specialist.every((g) => g.scope === 'assigned'), 'specialist grants must all be assigned-scope')
check(specialist.some((g) => g.capability === 'tickets.view') && specialist.some((g) => g.capability === 'tickets.update'), 'specialist needs tickets.view/update')
check(!specialist.some((g) => ['clients.reveal', 'clients.delete_data', 'exports.run', 'users.manage', 'data.delete'].includes(g.capability) || g.capability.startsWith('money.') || g.capability.startsWith('settings.')),
  'specialist must not hold client-reveal, money, export, user, settings or deletion capabilities')

const referrer = grantsByRole.get('referrer') || []
check(referrer.length === 2 && referrer.every((g) => g.scope === 'own' && ['referrals.view', 'earnings.view'].includes(g.capability)), 'referrer must hold only own referrals/earnings views')

const finance = grantsByRole.get('finance') || []
check(!finance.some((g) => g.capability.startsWith('clients.')), 'finance must not hold client capabilities')
const financeRefund = finance.find((g) => g.capability === 'money.refunds')
check(financeRefund?.constraints?.refundLimitGhs === 500, 'finance refunds must be capped at GHS 500 in seed constraints')

const laneFor = { lane_lead_academic: 'academic', lane_lead_media: 'media', lane_lead_technical: 'systems' }
for (const [roleKey, lane] of Object.entries(laneFor)) {
  const gs = grantsByRole.get(roleKey) || []
  check(gs.length > 0 && gs.every((g) => g.scope === 'lane'), `${roleKey} grants must all be lane-scope`)
  check(gs.every((g) => g.constraints?.lane === lane), `${roleKey} lane constraints must be ${lane}`)
  check(!gs.some((g) => ['reports.margin', 'money.revenue_view', 'clients.reveal'].includes(g.capability)), `${roleKey} must not hold margin/revenue/reveal capabilities`)
}

// --- old-vs-new matrix comparison (laneLeadScoped = false) ---
function legacyPrincipalCaps(principal) {
  const block = authzText.slice(authzText.indexOf('const CAPABILITIES'), authzText.indexOf('export function can'))
  const m = block.match(new RegExp(`${principal}: \\[([^\\]]+)\\]`))
  return m ? [...m[1].matchAll(/'([^']+)'/g)].map((x) => x[1]) : []
}
function legacyGranularSet(storedRole, principal) {
  const out = new Set()
  for (const cap of legacyPrincipalCaps(principal)) for (const key of legacyCapMap[cap] || [cap]) out.add(key)
  const extraKey = principal === 'none' ? storedRole : principal
  for (const key of legacyExtras[extraKey] || []) out.add(key)
  return out
}
const MAPPING = {
  super_admin: ['owner', 'owner'],
  admin: ['admin', 'admin'],
  academic_lead: ['admin', 'admin'],
  it_graphics_lead: ['admin', 'admin'],
  field_specialist: ['specialist', 'specialist'],
  agent: ['none', 'referrer'],
}
const EXPECTED_DIFFS = ['clients.delete_data', 'settings.commission_global', 'settings.retention'].sort()
const diffs = []
for (const [storedRole, [principal, catalogRole]] of Object.entries(MAPPING)) {
  const legacy = principal === 'none' ? new Set(legacyExtras[storedRole] || []) : legacyGranularSet(storedRole, principal)
  const current = new Set((grantsByRole.get(catalogRole) || []).filter((g) => g.scope !== 'deny').map((g) => g.capability))
  for (const capability of new Set([...legacy, ...current])) {
    if (legacy.has(capability) === current.has(capability)) continue
    const isIntentional = intentional.some((d) => d.capability === capability && (d.role === storedRole || d.role === catalogRole))
    diffs.push({ storedRole, catalogRole, capability, legacy: legacy.has(capability), current: current.has(capability), intentional: isIntentional })
  }
}
check(diffs.every((d) => d.intentional), `unexpected matrix differences: ${JSON.stringify(diffs.filter((d) => !d.intentional))}`)
for (const storedRole of ['admin', 'academic_lead', 'it_graphics_lead']) {
  const got = diffs.filter((d) => d.storedRole === storedRole).map((d) => d.capability).sort()
  check(JSON.stringify(got) === JSON.stringify(EXPECTED_DIFFS), `${storedRole} diffs must be exactly ${EXPECTED_DIFFS.join(', ')} (got ${got.join(', ') || 'none'})`)
}
check(diffs.filter((d) => ['super_admin', 'field_specialist', 'agent'].includes(d.storedRole)).length === 0, 'owner/specialist/agent matrices must match legacy exactly')

// --- SQL section 22 + schema wiring ---
const sql = read('supabase_setup.sql')
const sql22Start = sql.indexOf('-- 22. Role architecture core')
const sql23Start = sql.indexOf('-- 23. Stage 2', sql22Start)
const sql22 = sql.slice(sql22Start, sql23Start > sql22Start ? sql23Start : undefined)
check(sql22.length > 1000, 'SQL section 22 missing')
for (const table of ['capabilities', 'roles', 'role_capabilities', 'user_role_assignments', 'permission_grants', 'policy_versions']) {
  check(sql22.includes(`create table if not exists public.${table}`), `SQL 22 missing table ${table}`)
  check(sql22.includes(`create policy ${table}_select_staff`), `SQL 22 missing RLS policy for ${table}`)
}
const countInserts = (table) => sql22.split(`insert into public.${table}`).length - 1
check(countInserts('capabilities') === caps.length, `SQL 22 capability inserts (${countInserts('capabilities')}) must match seed (${caps.length})`)
check(countInserts('roles') === seededRoles.length, `SQL 22 role inserts (${countInserts('roles')}) must match seed (${seededRoles.length})`)
check(countInserts('role_capabilities') === grants.length, `SQL 22 grant inserts (${countInserts('role_capabilities')}) must match seed (${grants.length})`)
check(sql22.includes('referrer_level') && sql22.includes('worker_level'), 'SQL 22 must add user level columns')

const schema = read('lib/db/schema.ts')
for (const table of ['capabilities', 'roles', 'role_capabilities', 'user_role_assignments', 'permission_grants', 'policy_versions']) {
  check(schema.includes(`pgTable('${table}'`), `Drizzle schema missing ${table}`)
}

// --- resolver / guard / route wiring (source-level, DB-free) ---
const authzDb = read('lib/authz-db.ts')
check((authzDb.match(/eq\(roles\.activeFlag, true\)/g) || []).length >= 2, 'resolver must ignore inactive roles (base + lane substitution)')
check(authzDb.includes("(RISK_RANK[g.risk] ?? 0) >= 2"), 'resolver must enforce the earned/temporary ceiling')
check(authzDb.includes("g.scope === 'deny'"), 'resolver must honour deny grants')
check(authzDb.includes('startsAt') && authzDb.includes('endsAt') && authzDb.includes('expiresAt') && authzDb.includes('revokedAt'), 'resolver must enforce assignment/grant time windows')
check(read('lib/authz-server.ts').includes('loadEffectivePermissions') && read('lib/authz-server.ts').includes('legacySatisfies'), 'guard must consult the DB engine with legacy fallback')
const operations = read('lib/operations.ts')
check(operations.includes('rolesEngineEnabled: false') && operations.includes('laneLeadScoped: false'), 'role engine flags must default off')
check(read('lib/roles-matrix.ts').includes('LEGACY_GRANULAR_EXTRAS'), 'matrix comparison must include legacy granular extras')
const ticketsRoute = read('app/api/admin/tickets/route.ts')
check(ticketsRoute.includes('coreConditions.push(scopeCondition)'), 'degraded tickets fallback must preserve scope')
check(ticketsRoute.includes("hasGranular(effectivePerms, 'tickets.assign')"), 'assignable list must respect granular tickets.assign when engine is on')
check(read('app/api/admin/clients/delete-data/route.ts').includes("hasGranular(perms, 'clients.delete_data')"), 'client-data deletion must require the critical granular capability when engine is on')
const settingsRoute = read('app/api/admin/settings/route.ts')
check(settingsRoute.includes("hasGranular(perms, 'settings.retention')") && settingsRoute.includes("hasGranular(perms, 'settings.roles')"), 'settings updates must require granular critical caps for retention/role-engine fields when engine is on')

if (failures.length) {
  console.error(`\nStage 1 role checks failed (${failures.length}):`)
  for (const f of failures) console.error(`  - ${f}`)
  process.exit(1)
}
console.log(`Stage 1 role checks passed: ${caps.length} capabilities, ${seededRoles.length} roles, ${grants.length} grants; matrix diffs = ${diffs.length} intentional (Admin -> Owner-only: ${EXPECTED_DIFFS.join(', ')}).`)
