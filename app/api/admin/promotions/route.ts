import { NextResponse } from 'next/server'
import { desc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { promotionCases, promotionRules, promotionSnapshots, users } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { hasGranular, loadEffectivePermissions } from '@/lib/authz-db'
import { requireRoleEditor } from '@/lib/roles-admin'
import { DEFAULT_RULES, loadPromotionRules, updatePromotionRule, type PromotionRuleKey } from '@/lib/promotions'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

async function promotionGate() {
  const allowed = await guard('manage_users')
  if (!allowed.ok) return allowed
  const perms = await loadEffectivePermissions(allowed.user.id, allowed.user.role).catch(() => null)
  if (perms && !hasGranular(perms, 'applications.review')) {
    return { ok: false as const, response: NextResponse.json({ error: 'Your role does not allow this action.' }, { status: 403 }) }
  }
  return allowed
}

/** Promotion queue: cases (with nominee names), snapshots, and rule values/labels. */
export async function GET() {
  const allowed = await promotionGate()
  if (!allowed.ok) return allowed.response
  const [caseRows, snapshotRows, ruleRows] = await Promise.all([
    db.select({
      id: promotionCases.id, userId: promotionCases.userId, userName: users.name, userEmail: users.email,
      targetRole: promotionCases.targetRole, source: promotionCases.source, status: promotionCases.status,
      metrics: promotionCases.metrics, gates: promotionCases.gates, reason: promotionCases.reason,
      probationEndsAt: promotionCases.probationEndsAt, decidedAt: promotionCases.decidedAt,
      createdAt: promotionCases.createdAt,
    }).from(promotionCases)
      .innerJoin(users, eq(users.id, promotionCases.userId))
      .orderBy(desc(promotionCases.createdAt)).limit(100),
    db.select({
      id: promotionSnapshots.id, periodMonth: promotionSnapshots.periodMonth, status: promotionSnapshots.status,
      snapshotAt: promotionSnapshots.snapshotAt, disputeUntil: promotionSnapshots.disputeUntil,
      rows: promotionSnapshots.metrics,
    }).from(promotionSnapshots).orderBy(desc(promotionSnapshots.periodMonth)).limit(12),
    db.select({ key: promotionRules.key, label: promotionRules.label, value: promotionRules.value }).from(promotionRules),
  ])
  const rules = await loadPromotionRules()
  const labels = Object.fromEntries(ruleRows.map((r) => [r.key, r.label || r.key]))
  return NextResponse.json({ cases: caseRows, snapshots: snapshotRows, rules, labels })
}

const RULE_LIMITS: Partial<Record<PromotionRuleKey, number>> = {
  dispute_days: 30,
  probation_days: 120,
  eligible_limit: 50,
  min_paid_jobs: 500,
  min_earned_ghs: 1_000_000,
  min_avg_rating: 5,
  max_integrity_flags_90d: 100,
  probation_max_complaints: 100,
  probation_max_integrity: 100,
  demote_below_paid_jobs: 500,
}

/** Edit one promotion rule (owner only, AAL2 via the role-editor gate). */
export async function PATCH(request: Request) {
  const allowed = await requireRoleEditor()
  if (!allowed.ok) return allowed.response
  const body = await request.json().catch(() => null)
  const key = typeof body?.key === 'string' ? body.key : ''
  const value = Number(body?.value)
  if (!(key in DEFAULT_RULES)) return NextResponse.json({ error: 'Unknown promotion rule.' }, { status: 400 })
  if (!Number.isFinite(value) || value < 0 || value > (RULE_LIMITS[key as PromotionRuleKey] ?? 100000)) {
    return NextResponse.json({ error: 'Rule value is out of range.' }, { status: 400 })
  }
  const ok = await updatePromotionRule(key, value, allowed.user.id)
  if (!ok) return NextResponse.json({ error: 'Could not save the rule.' }, { status: 500 })
  await audit({ actor: allowed.user, action: 'promotion.rules_update', entity: 'promotion_rule', entityId: key, detail: { value }, request })
  return NextResponse.json({ ok: true, rules: await loadPromotionRules() })
}
