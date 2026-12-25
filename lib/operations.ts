import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { settings } from '@/lib/db/schema'
import { logError } from '@/lib/log'

export type OperationsConfig = {
  /** Revision rounds included free per ticket before extras are flagged. */
  revisionRoundsIncluded: number
  /** Months after a ticket closes before its personal details are anonymized. */
  anonymizeClosedAfterMonths: number
  /** Highest referrer commission % an admin may set per person. */
  commissionRateMaxPercent: number
  /** Highest specialist fee default (% of price) an admin may set per person. */
  specialistRateMaxPercent: number
  /** Multi-level upline override accrual. Off by default (regulatory caution). */
  uplineOverrideEnabled: boolean
  /** Data-driven role engine (Stage 1). Off = legacy principal checks. */
  rolesEngineEnabled: boolean
  /** Lane leads resolve to lane-scoped roles instead of Admin. */
  laneLeadScoped: boolean
  /** Deliverables: max single file size (MB). */
  maxDeliverableMb: number
  /** Deliverables: max total per ticket across live files (MB). */
  maxTicketDeliverableMb: number
  /** Deliverables: days after client sign-off before files are deleted. */
  deliverableRetentionAfterSignoffDays: number
  /** Deliverables: days after approval before files are deleted if never signed off. */
  deliverableRetentionAfterApprovalDays: number
  /** Hours a ticket may sit "In review" before it is flagged overdue for review. */
  reviewWarnHours: number
  /** Storage plan limit (GB) for the health card. 0 = auto (R2 free 10 GB, Supabase free 1 GB). */
  storageLimitGb: number
  /** Paystack: percentage of the quote charged on the first payment link (100 = full). */
  depositPercent: number
  /** Idle session timeout in minutes for Owner/Admin accounts (default 30). */
  idleTimeoutMinutes: number
  /** Opt-in longer idle timeout for specialists, only when "Stay signed in" is checked. */
  specialistIdleMinutes: number
  /** Opt-in longer idle timeout for referral agents, only when "Stay signed in" is checked. */
  agentIdleMinutes: number
}

export const defaultOperationsConfig: OperationsConfig = {
  revisionRoundsIncluded: 2,
  anonymizeClosedAfterMonths: 12,
  commissionRateMaxPercent: 25,
  specialistRateMaxPercent: 70,
  uplineOverrideEnabled: false,
  rolesEngineEnabled: false,
  laneLeadScoped: false,
  maxDeliverableMb: 25,
  maxTicketDeliverableMb: 100,
  deliverableRetentionAfterSignoffDays: 30,
  deliverableRetentionAfterApprovalDays: 60,
  reviewWarnHours: 48,
  storageLimitGb: 0,
  depositPercent: 100,
  idleTimeoutMinutes: 30,
  specialistIdleMinutes: 30,
  agentIdleMinutes: 30,
}

function clampInt(value: unknown, fallback: number, min: number, max: number): number {
  const n = Math.round(Number(value))
  if (!Number.isFinite(n)) return fallback
  return Math.min(max, Math.max(min, n))
}

export function sanitizeOperationsConfig(raw: unknown): OperationsConfig {
  if (!raw || typeof raw !== 'object') return defaultOperationsConfig
  const value = raw as Partial<OperationsConfig>
  return {
    revisionRoundsIncluded: clampInt(value.revisionRoundsIncluded, defaultOperationsConfig.revisionRoundsIncluded, 0, 20),
    anonymizeClosedAfterMonths: clampInt(value.anonymizeClosedAfterMonths, defaultOperationsConfig.anonymizeClosedAfterMonths, 1, 60),
    commissionRateMaxPercent: clampInt(value.commissionRateMaxPercent, defaultOperationsConfig.commissionRateMaxPercent, 0, 100),
    specialistRateMaxPercent: clampInt(value.specialistRateMaxPercent, defaultOperationsConfig.specialistRateMaxPercent, 0, 100),
    uplineOverrideEnabled: value.uplineOverrideEnabled === true,
    rolesEngineEnabled: value.rolesEngineEnabled === true,
    laneLeadScoped: value.laneLeadScoped === true,
    maxDeliverableMb: clampInt(value.maxDeliverableMb, defaultOperationsConfig.maxDeliverableMb, 1, 200),
    maxTicketDeliverableMb: clampInt(value.maxTicketDeliverableMb, defaultOperationsConfig.maxTicketDeliverableMb, 1, 1000),
    deliverableRetentionAfterSignoffDays: clampInt(value.deliverableRetentionAfterSignoffDays, defaultOperationsConfig.deliverableRetentionAfterSignoffDays, 1, 365),
    deliverableRetentionAfterApprovalDays: clampInt(value.deliverableRetentionAfterApprovalDays, defaultOperationsConfig.deliverableRetentionAfterApprovalDays, 1, 365),
    reviewWarnHours: clampInt(value.reviewWarnHours, defaultOperationsConfig.reviewWarnHours, 1, 720),
    storageLimitGb: clampInt(value.storageLimitGb, 0, 0, 100000),
    depositPercent: clampInt(value.depositPercent, defaultOperationsConfig.depositPercent, 5, 100),
    idleTimeoutMinutes: clampInt(value.idleTimeoutMinutes, defaultOperationsConfig.idleTimeoutMinutes, 15, 1440),
    specialistIdleMinutes: clampInt(value.specialistIdleMinutes, defaultOperationsConfig.specialistIdleMinutes, 30, 10080),
    agentIdleMinutes: clampInt(value.agentIdleMinutes, defaultOperationsConfig.agentIdleMinutes, 30, 10080),
  }
}

export async function loadOperationsConfig(): Promise<OperationsConfig> {
  try {
    const [row] = await db.select({ operationsConfig: settings.operationsConfig }).from(settings).where(eq(settings.id, 1)).limit(1)
    return sanitizeOperationsConfig(row?.operationsConfig)
  } catch (error) {
    logError('Operations config load failed, using defaults:')
    return defaultOperationsConfig
  }
}
