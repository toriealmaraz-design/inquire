import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { settings } from '@/lib/db/schema'
import {
  academicLevels,
  deadlineOptions,
  quoteCategories,
  type QuoteCategory,
  type ScopeTrack,
} from '@/components/intake/pricing'
import { logError } from '@/lib/log'

export type PricingCategory = QuoteCategory
export type PricingDeadline = { value: string; multiplier: number }

export type PricingConfig = {
  categories: PricingCategory[]
  levels: Record<string, number>
  deadlines: PricingDeadline[]
  citationAudit: number
  maxVolume: number
  depositRule: { jobSizeGhs: number; percent: number } | null
  turnaroundLabels: string[]
  referralDiscount: { percent: number; expiryDays: number; oneTimeUse: boolean } | null
}

export type QuoteInput = {
  lane: string
  hours?: number | null
  pages?: number | null
  deadline?: string | null
  academicLevel?: string | null
  citationAudit?: boolean
}

export type QuoteResult = {
  lane: string
  track: ScopeTrack
  unit: string
  volume: number
  deadline: string
  academicLevel: string
  multiplier: number
  levelMultiplier: number
  low: number
  high: number
  total: number
  citationAudit: boolean
  breakdown: Record<string, unknown>
}

const DEFAULT_LEVELS: Record<string, number> = {
  Diploma: 0.9,
  Undergraduate: 1,
  Masters: 1.2,
  Doctoral: 1.4,
}

export const defaultPricingConfig: PricingConfig = {
  categories: quoteCategories.map((category) => ({ ...category })),
  levels: { ...DEFAULT_LEVELS },
  deadlines: deadlineOptions.map(({ value, multiplier }) => ({ value, multiplier })),
  citationAudit: 15,
  maxVolume: 20,
  depositRule: null,
  turnaroundLabels: ['Under 6 hours', '6–24 hours', '24–72 hours', '72 hours+'],
  referralDiscount: { percent: 15, expiryDays: 90, oneTimeUse: true },
}

function mergeConfig(raw: unknown): PricingConfig {
  if (!raw || typeof raw !== 'object') return defaultPricingConfig
  const value = raw as Partial<PricingConfig>
  const categories = Array.isArray(value.categories)
    ? value.categories
        .filter((item): item is PricingCategory => !!item && typeof item.title === 'string' && typeof item.lowRate === 'number' && typeof item.highRate === 'number')
        .map((item) => ({ ...item }))
    : defaultPricingConfig.categories
  return {
    categories: categories.length ? categories : defaultPricingConfig.categories,
    levels: value.levels && typeof value.levels === 'object' ? { ...DEFAULT_LEVELS, ...value.levels } : defaultPricingConfig.levels,
    deadlines: Array.isArray(value.deadlines) && value.deadlines.length
      ? value.deadlines.filter((item) => item && typeof item.value === 'string' && Number.isFinite(item.multiplier)).map((item) => ({ value: item.value, multiplier: Number(item.multiplier) }))
      : defaultPricingConfig.deadlines,
    citationAudit: Number.isFinite(value.citationAudit) ? Number(value.citationAudit) : defaultPricingConfig.citationAudit,
    maxVolume: Number.isFinite(value.maxVolume) ? Number(value.maxVolume) : defaultPricingConfig.maxVolume,
    depositRule: value.depositRule && typeof value.depositRule === 'object' && Number.isFinite(value.depositRule.jobSizeGhs) && Number.isFinite(value.depositRule.percent) && value.depositRule.percent >= 0 && value.depositRule.percent <= 100
      ? { jobSizeGhs: value.depositRule.jobSizeGhs, percent: value.depositRule.percent }
      : defaultPricingConfig.depositRule,
    turnaroundLabels: Array.isArray(value.turnaroundLabels) && value.turnaroundLabels.length
      ? value.turnaroundLabels
      : defaultPricingConfig.turnaroundLabels,
    referralDiscount: value.referralDiscount && typeof value.referralDiscount === 'object' && Number.isFinite(value.referralDiscount.percent) && Number.isFinite(value.referralDiscount.expiryDays) && value.referralDiscount.oneTimeUse !== undefined
      ? { percent: value.referralDiscount.percent, expiryDays: value.referralDiscount.expiryDays, oneTimeUse: value.referralDiscount.oneTimeUse }
      : defaultPricingConfig.referralDiscount,
  }
}

export async function loadPricingConfig(): Promise<PricingConfig> {
  try {
    const [row] = await db.select({ pricingConfig: settings.pricingConfig }).from(settings).where(eq(settings.id, 1)).limit(1)
    return mergeConfig(row?.pricingConfig)
  } catch (error) {
    logError('Pricing config load failed, using defaults:')
    return defaultPricingConfig
  }
}

export function sanitizePricingConfig(raw: unknown): PricingConfig {
  return mergeConfig(raw)
}

/**
 * Same variables and rounding as the public estimator in
 * components/intake/pricing.ts, so a quote built here cannot silently diverge.
 */
export function computeQuote(config: PricingConfig, input: QuoteInput): QuoteResult {
  const wanted = (input.lane || '').trim()
  const category = config.categories.find((item) => item.id === wanted || item.title === wanted) ?? config.categories[0]
  const deadline = config.deadlines.find((item) => item.value === input.deadline) ?? config.deadlines.find((item) => item.value === 'Standard') ?? config.deadlines[0]
  const academicLevel = input.academicLevel && config.levels[input.academicLevel] !== undefined ? input.academicLevel : 'Undergraduate'
  const level = config.levels[academicLevel] ?? 1
  const multiplier = deadline?.multiplier ?? 1
  const supplied = category.unit === 'hours' ? input.hours : input.pages
  const volume = Math.min(config.maxVolume, Math.max(1, Math.round(Number(supplied ?? 1) || 1)))
  const citationAudit = Boolean(input.citationAudit)
  const audit = citationAudit ? config.citationAudit : 0
  const low = Math.round(category.lowRate * volume * level * multiplier + audit)
  const high = Math.round(category.highRate * volume * level * multiplier + audit)
  return {
    lane: category.title,
    track: category.track,
    unit: category.unit,
    volume,
    deadline: deadline?.value ?? 'Standard',
    academicLevel,
    multiplier,
    levelMultiplier: level,
    low,
    high,
    total: Math.round((low + high) / 2),
    citationAudit,
    breakdown: {
      lowRate: category.lowRate,
      highRate: category.highRate,
      volume,
      unit: category.unit,
      levelMultiplier: level,
      deadlineMultiplier: multiplier,
      citationAudit: audit,
      formula: 'rate × volume × level × deadline + audit',
    },
  }
}

export function quoteMessage(input: {
  ticketId: string
  result: QuoteResult
  clientName?: string | null
  expiresInDays?: number
}): string {
  const { result } = input
  const range = result.low === result.high ? `GHS ${result.low}` : `GHS ${result.low}–${result.high}`
  return [
    `Hello${input.clientName ? ` ${input.clientName}` : ''},`,
    '',
    `Here is the quote for ticket ${input.ticketId}: ${result.lane}.`,
    `Scope: ${result.volume} ${result.unit} · ${result.deadline} · ${result.academicLevel}${result.citationAudit ? ' · citation audit included' : ''}.`,
    `Estimate: ${range}. The agreed total is GHS ${result.total}.`,
    '',
    'This price is held for 7 days. Reply here to approve and we will start.',
    '',
    'Gemini Nexus',
  ].join('\n')
}

export function levelOptions(): string[] {
  return academicLevels
}
