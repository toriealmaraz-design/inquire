import { and, eq, gte, lte, sql } from 'drizzle-orm'
import { db, pool } from '@/lib/db'
import { complaints, promotionCases, promotionRules, promotionSnapshots, submissions, userRoleAssignments, users, type PromotionCase } from '@/lib/db/schema'
import { audit } from '@/lib/audit'
import type { AppUser } from '@/lib/auth'

/**
 * Earned promotion engine (Stage 2): monthly GMT leaderboard snapshot →
 * dispute window → quality-gate eligibility → human approval → 30-day
 * probation (earned assignment) → confirm or revert. All thresholds are
 * data (promotion_rules, SQL §23), editable by the owner. Confirm/revert
 * at probation end is evaluated by the daily maintenance cron; demotion
 * review is raised when a confirmed holder falls below the paid-jobs floor.
 */
export const DEFAULT_RULES = {
  dispute_days: 3,
  probation_days: 30,
  eligible_limit: 5,
  min_paid_jobs: 5,
  min_earned_ghs: 500,
  min_avg_rating: 4,
  max_integrity_flags_90d: 0,
  probation_max_complaints: 2,
  probation_max_integrity: 1,
  demote_below_paid_jobs: 2,
} as const

export type PromotionRuleKey = keyof typeof DEFAULT_RULES
export type PromotionRules = Record<PromotionRuleKey, number>

export const PROMOTION_TARGET_ROLE = 'community_admin'

const DAY_MS = 86_400_000

export async function loadPromotionRules(): Promise<PromotionRules> {
  const rules = { ...DEFAULT_RULES } as Record<string, number>
  try {
    const rows = await db.select({ key: promotionRules.key, value: promotionRules.value }).from(promotionRules)
    for (const row of rows) {
      const n = Number(row.value)
      if (row.key in rules && Number.isFinite(n)) rules[row.key] = n
    }
  } catch {
    // §23 not applied yet — defaults keep the engine safe.
  }
  return rules as PromotionRules
}

export async function updatePromotionRule(key: string, value: number, actorId: number): Promise<boolean> {
  if (!(key in DEFAULT_RULES) || !Number.isFinite(value) || value < 0) return false
  await db.insert(promotionRules).values({ key, value, updatedBy: actorId, updatedAt: new Date() })
    .onConflictDoUpdate({ target: promotionRules.key, set: { value, updatedBy: actorId, updatedAt: new Date() } })
  return true
}

export type ReferrerMetrics = {
  userId: number
  name: string
  paidJobs: number
  earnedGhs: number
  referrals: number
  ratingsCount: number
  avgRating: number | null
  rank: number
}

function monthRange(periodStart: Date): { start: Date; end: Date; key: string } {
  const start = new Date(Date.UTC(periodStart.getUTCFullYear(), periodStart.getUTCMonth(), 1))
  const end = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth() + 1, 1))
  return { start, end, key: start.toISOString().slice(0, 10) }
}

export async function computeMonthlyMetrics(periodStart: Date): Promise<ReferrerMetrics[]> {
  const { start, end } = monthRange(periodStart)
  const main = await pool.query<{ id: number; name: string; paid_jobs: number; earned: number; referrals: number }>(
    `select u.id, u.name,
       count(s.id) filter (where s.referred_by = u.id and s.paid_at >= $1 and s.paid_at < $2)::int as paid_jobs,
       coalesce(sum(s.referral_commission_ghs) filter (where s.paid_at >= $1 and s.paid_at < $2), 0)::float as earned,
       count(s.id) filter (where s.referred_by = u.id and s.created_at >= $1 and s.created_at < $2)::int as referrals
     from users u left join submissions s on s.referred_by = u.id
     where u.role = 'agent' and u.status = 'active'
     group by u.id, u.name`,
    [start.toISOString(), end.toISOString()],
  )
  const ratings = await pool.query<{ user_id: number; ratings_count: number; avg_rating: number | null }>(
    `select s.referred_by as user_id, count(*)::int as ratings_count, avg(r.rating)::float as avg_rating
     from ticket_ratings r join submissions s on s.id = r.submission_id
     where s.referred_by is not null and r.created_at >= $1 and r.created_at < $2
     group by s.referred_by`,
    [start.toISOString(), end.toISOString()],
  )
  const ratingByUser = new Map(ratings.rows.map((r) => [r.user_id, r]))
  const rows = main.rows
    .map((r) => {
      const rating = ratingByUser.get(r.id)
      return {
        userId: r.id,
        name: r.name,
        paidJobs: r.paid_jobs,
        earnedGhs: Math.round(Number(r.earned || 0) * 100) / 100,
        referrals: r.referrals,
        ratingsCount: rating?.ratings_count ?? 0,
        avgRating: rating?.avg_rating != null ? Math.round(Number(rating.avg_rating) * 100) / 100 : null,
        rank: 0,
      }
    })
    .sort((a, b) => b.paidJobs - a.paidJobs || b.earnedGhs - a.earnedGhs || b.referrals - a.referrals || a.name.localeCompare(b.name))
  rows.forEach((r, i) => { r.rank = i + 1 })
  return rows
}

export type GateMetrics = { paidJobs: number; earnedGhs: number; ratingsCount: number; avgRating: number | null; integrityFlags90d: number }
export type GateResult = { passed: boolean; failures: string[]; notes: string[] }

/** Pure quality-gate evaluation (used by snapshot eligibility and approvals). */
export function evaluateGates(m: GateMetrics, rules: PromotionRules): GateResult {
  const failures: string[] = []
  const notes: string[] = []
  if (m.paidJobs < rules.min_paid_jobs) failures.push(`paid referrals ${m.paidJobs} below minimum ${rules.min_paid_jobs}`)
  if (m.earnedGhs < rules.min_earned_ghs) failures.push(`earned GHS ${m.earnedGhs} below minimum ${rules.min_earned_ghs}`)
  if (m.ratingsCount >= 3 && m.avgRating != null && m.avgRating < rules.min_avg_rating) {
    failures.push(`average rating ${m.avgRating} below minimum ${rules.min_avg_rating}`)
  } else if (m.ratingsCount < 3) {
    notes.push('fewer than 3 ratings this month — rating gate not applied')
  }
  if (m.integrityFlags90d > rules.max_integrity_flags_90d) {
    failures.push(`integrity flags ${m.integrityFlags90d} above maximum ${rules.max_integrity_flags_90d} (90 days)`)
  }
  return { passed: failures.length === 0, failures, notes }
}

export async function qualityForUser(userId: number, since: Date): Promise<{ integrityFlags: number; complaints: number }> {
  const [integrity] = await db.select({ n: sql<number>`count(*)::int` }).from(submissions)
    .where(and(eq(submissions.referredBy, userId), eq(submissions.integrityFlag, true), gte(submissions.createdAt, since)))
  const [complaintsCount] = await db.select({ n: sql<number>`count(*)::int` }).from(complaints)
    .where(and(eq(complaints.userId, userId), gte(complaints.createdAt, since)))
  return { integrityFlags: integrity?.n ?? 0, complaints: complaintsCount?.n ?? 0 }
}

async function seedCaseIfAbsent(input: {
  userId: number
  source: 'snapshot' | 'nomination' | 'manual'
  snapshotId?: number | null
  metrics?: Record<string, unknown> | null
  gates?: GateResult | null
  reason?: string | null
  nominatedBy?: number | null
}): Promise<number | null> {
  try {
    const [row] = await db.insert(promotionCases).values({
      userId: input.userId,
      targetRole: PROMOTION_TARGET_ROLE,
      source: input.source,
      status: input.source === 'snapshot' ? 'eligible' : 'nominated',
      snapshotId: input.snapshotId ?? null,
      metrics: input.metrics ?? null,
      gates: input.gates ?? null,
      reason: input.reason ?? null,
      nominatedBy: input.nominatedBy ?? null,
    }).onConflictDoNothing().returning({ id: promotionCases.id })
    return row?.id ?? null
  } catch {
    return null
  }
}

/** Owner nomination (Stage 0 flag) → promotion case. Best-effort: never breaks the nominate endpoint. */
export async function ensureNominationCase(userId: number, reason: string, actorId: number): Promise<number | null> {
  return seedCaseIfAbsent({ userId, source: 'nomination', reason, nominatedBy: actorId })
}

export async function createSnapshot(periodStart: Date): Promise<{ id: number | null; created: boolean }> {
  const rules = await loadPromotionRules()
  const { key } = monthRange(periodStart)
  const [existing] = await db.select({ id: promotionSnapshots.id }).from(promotionSnapshots).where(eq(promotionSnapshots.periodMonth, key)).limit(1)
  if (existing) return { id: existing.id, created: false }
  const metrics = await computeMonthlyMetrics(periodStart)
  const now = new Date()
  const [row] = await db.insert(promotionSnapshots).values({
    periodMonth: key,
    metrics,
    status: 'dispute_window',
    snapshotAt: now,
    disputeUntil: new Date(now.getTime() + rules.dispute_days * DAY_MS),
  }).onConflictDoNothing().returning({ id: promotionSnapshots.id })
  return { id: row?.id ?? null, created: !!row }
}

/** Finalize snapshots whose dispute window has passed: raise eligible + demotion-review cases. */
export async function finalizeDueSnapshots(): Promise<{ finalized: number; casesCreated: number }> {
  const rules = await loadPromotionRules()
  const now = new Date()
  const due = await db.select().from(promotionSnapshots)
    .where(and(eq(promotionSnapshots.status, 'dispute_window'), lte(promotionSnapshots.disputeUntil, now)))
  let casesCreated = 0
  for (const snapshot of due) {
    const metrics = (snapshot.metrics as ReferrerMetrics[]) || []
    const byUser = new Map(metrics.map((m) => [m.userId, m]))
    // Eligibility: top-N by rank passing quality gates.
    const since90 = new Date(now.getTime() - 90 * DAY_MS)
    for (const row of metrics.filter((m) => m.rank <= rules.eligible_limit)) {
      const quality = await qualityForUser(row.userId, since90)
      const gates = evaluateGates({ paidJobs: row.paidJobs, earnedGhs: row.earnedGhs, ratingsCount: row.ratingsCount, avgRating: row.avgRating, integrityFlags90d: quality.integrityFlags }, rules)
      if (!gates.passed) continue
      const id = await seedCaseIfAbsent({
        userId: row.userId,
        source: 'snapshot',
        snapshotId: snapshot.id,
        metrics: row as unknown as Record<string, unknown>,
        gates,
        reason: `Monthly ${snapshot.periodMonth} snapshot rank #${row.rank}`,
      })
      if (id) casesCreated++
    }
    // Demotion review: confirmed earned holders below the paid-jobs floor this month.
    const holders = await db.select({ userId: userRoleAssignments.userId })
      .from(userRoleAssignments)
      .where(and(
        eq(userRoleAssignments.roleKey, PROMOTION_TARGET_ROLE),
        eq(userRoleAssignments.source, 'earned'),
        eq(userRoleAssignments.status, 'active'),
      ))
    for (const holder of holders) {
      const row = byUser.get(holder.userId)
      const paidJobs = row?.paidJobs ?? 0
      if (paidJobs >= rules.demote_below_paid_jobs) continue
      const id = await seedCaseIfAbsent({
        userId: holder.userId,
        source: 'snapshot',
        snapshotId: snapshot.id,
        metrics: (row ?? { userId: holder.userId, paidJobs: 0, earnedGhs: 0, referrals: 0, ratingsCount: 0, avgRating: null, rank: 0 }) as unknown as Record<string, unknown>,
        reason: `Paid referrals ${paidJobs} below floor ${rules.demote_below_paid_jobs} in ${snapshot.periodMonth}`,
      })
      if (id) {
        // Demotion cases arrive pre-decided as reviews, not promotions.
        await db.update(promotionCases).set({ status: 'demotion_review', updatedAt: new Date() }).where(eq(promotionCases.id, id))
        casesCreated++
      }
    }
    await db.update(promotionSnapshots).set({ status: 'final' }).where(eq(promotionSnapshots.id, snapshot.id))
  }
  return { finalized: due.length, casesCreated }
}

export async function approveCase(caseRow: PromotionCase, actor: AppUser): Promise<{ ok: true } | { ok: false; error: string }> {
  const rules = await loadPromotionRules()
  const now = new Date()
  const metricsRows = await computeMonthlyMetrics(new Date(now.getTime() - 30 * DAY_MS)).catch(() => [] as ReferrerMetrics[])
  const mine = metricsRows.find((m) => m.userId === caseRow.userId)
  const quality = await qualityForUser(caseRow.userId, new Date(now.getTime() - 90 * DAY_MS))
  const gates = evaluateGates({
    paidJobs: mine?.paidJobs ?? 0,
    earnedGhs: mine?.earnedGhs ?? 0,
    ratingsCount: mine?.ratingsCount ?? 0,
    avgRating: mine?.avgRating ?? null,
    integrityFlags90d: quality.integrityFlags,
  }, rules)
  const [assignment] = await db.insert(userRoleAssignments).values({
    userId: caseRow.userId,
    roleKey: caseRow.targetRole,
    source: 'earned',
    status: 'probation',
    startsAt: now,
    grantedBy: actor.id,
    reason: caseRow.reason || 'Promotion approved',
  }).returning({ id: userRoleAssignments.id })
  const probationEndsAt = new Date(now.getTime() + rules.probation_days * DAY_MS)
  await db.update(promotionCases).set({
    status: 'probation',
    assignmentId: assignment.id,
    metrics: (mine ?? null) as unknown as Record<string, unknown> | null,
    gates,
    decidedBy: actor.id,
    decidedAt: now,
    probationEndsAt,
    updatedAt: now,
  }).where(eq(promotionCases.id, caseRow.id))
  await db.update(users).set({ referrerLevel: caseRow.targetRole, updatedAt: now }).where(eq(users.id, caseRow.userId))
  await audit({ actor, action: 'promotion.approve', entity: 'promotion_case', entityId: caseRow.id, detail: { userId: caseRow.userId, role: caseRow.targetRole, probationEndsAt: probationEndsAt.toISOString(), gatesPassed: gates.passed }, })
  return { ok: true }
}

async function settleCase(caseRow: PromotionCase, outcome: 'confirmed' | 'reverted' | 'demoted', actor: AppUser | null): Promise<void> {
  const now = new Date()
  if (caseRow.assignmentId) {
    await db.update(userRoleAssignments)
      .set({ status: outcome === 'confirmed' ? 'active' : 'ended' })
      .where(eq(userRoleAssignments.id, caseRow.assignmentId))
  }
  if (outcome !== 'confirmed') {
    const [user] = await db.select({ referrerLevel: users.referrerLevel }).from(users).where(eq(users.id, caseRow.userId)).limit(1)
    if (user?.referrerLevel === caseRow.targetRole) {
      await db.update(users).set({ referrerLevel: null, updatedAt: now }).where(eq(users.id, caseRow.userId))
    }
  }
  await db.update(promotionCases).set({
    status: outcome,
    decidedBy: actor?.id ?? caseRow.decidedBy,
    decidedAt: actor ? now : caseRow.decidedAt,
    updatedAt: now,
  }).where(eq(promotionCases.id, caseRow.id))
  if (actor) {
    await audit({ actor, action: `promotion.${outcome}`, entity: 'promotion_case', entityId: caseRow.id, detail: { userId: caseRow.userId, role: caseRow.targetRole } })
  }
}

export async function confirmCase(caseRow: PromotionCase, actor: AppUser): Promise<void> {
  await settleCase(caseRow, 'confirmed', actor)
}

export async function revertCase(caseRow: PromotionCase, actor: AppUser): Promise<void> {
  await settleCase(caseRow, 'reverted', actor)
}

export async function demoteCase(caseRow: PromotionCase, actor: AppUser): Promise<void> {
  await settleCase(caseRow, 'demoted', actor)
}

/** Probation quality: complaints + integrity flags inside the probation window. */
export async function evaluateProbation(caseRow: PromotionCase, rules: PromotionRules): Promise<{ passed: boolean; complaints: number; integrityFlags: number }> {
  const now = new Date()
  const ends = caseRow.probationEndsAt ? new Date(caseRow.probationEndsAt).getTime() : now.getTime()
  const since = new Date(ends - rules.probation_days * DAY_MS)
  const quality = await qualityForUser(caseRow.userId, since)
  return {
    passed: quality.complaints <= rules.probation_max_complaints && quality.integrityFlags <= rules.probation_max_integrity,
    complaints: quality.complaints,
    integrityFlags: quality.integrityFlags,
  }
}

/** Daily cron entry point (idempotent): snapshot → finalize → probation endings. */
export async function runPromotionMaintenance(): Promise<{ snapshotsCreated: number; finalized: number; casesCreated: number; probationConfirmed: number; probationReverted: number }> {
  const rules = await loadPromotionRules()
  const now = new Date()
  const prevMonth = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
  const snapshot = await createSnapshot(prevMonth)
  const fin = await finalizeDueSnapshots()
  let probationConfirmed = 0
  let probationReverted = 0
  const ending = await db.select().from(promotionCases)
    .where(and(eq(promotionCases.status, 'probation'), lte(sql`${promotionCases.probationEndsAt}`, now)))
  for (const caseRow of ending) {
    const result = await evaluateProbation(caseRow, rules)
    if (result.passed) {
      await settleCase(caseRow, 'confirmed', null)
      probationConfirmed++
    } else {
      await settleCase(caseRow, 'reverted', null)
      probationReverted++
    }
  }
  return { snapshotsCreated: snapshot.created ? 1 : 0, finalized: fin.finalized, casesCreated: fin.casesCreated, probationConfirmed, probationReverted }
}
