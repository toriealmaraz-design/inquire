import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { settings } from '@/lib/db/schema'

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
}

export const defaultOperationsConfig: OperationsConfig = {
  revisionRoundsIncluded: 2,
  anonymizeClosedAfterMonths: 12,
  commissionRateMaxPercent: 25,
  specialistRateMaxPercent: 70,
  uplineOverrideEnabled: false,
  rolesEngineEnabled: false,
  laneLeadScoped: false,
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
  }
}

export async function loadOperationsConfig(): Promise<OperationsConfig> {
  try {
    const [row] = await db.select({ operationsConfig: settings.operationsConfig }).from(settings).where(eq(settings.id, 1)).limit(1)
    return sanitizeOperationsConfig(row?.operationsConfig)
  } catch (error) {
    console.error('Operations config load failed, using defaults:', error)
    return defaultOperationsConfig
  }
}
