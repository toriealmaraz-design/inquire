/**
 * Pure Stage G growth helpers: attribution parsing/sanitising, tracked-link
 * building, and funnel maths. No database or browser APIs live here so the
 * rules can be exercised by scripts/check-growth-stage.mjs.
 */

export type GrowthEventName = 'page_view' | 'brief_submitted' | 'referral_click'

export type GrowthAttribution = {
  source: string
  medium: string
  campaign: string
  content: string
}

export type GrowthEventInput = GrowthAttribution & {
  event: string
  path: string
  referrer?: string | null
}

export const GROWTH_ATTRIBUTION_KEY = 'gnx_attribution_v1'
export const GROWTH_ATTRIBUTION_DAYS = 30

const EVENT_NAMES = new Set<string>(['page_view', 'brief_submitted', 'referral_click'])
const TRACKED_PATHS = new Set(['/', '/intake', '/workflow', '/faq', '/about', '/feedback', '/r'])

export function slugifyGrowthValue(value: unknown, maxLength: number) {
  if (typeof value !== 'string') return ''
  return value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, maxLength)
    .replace(/-+$/g, '')
}

export function sanitizeAttribution(input: Partial<Record<keyof GrowthAttribution, unknown>> | null | undefined): GrowthAttribution {
  return {
    source: slugifyGrowthValue(input?.source, 80),
    medium: slugifyGrowthValue(input?.medium, 40),
    campaign: slugifyGrowthValue(input?.campaign, 120),
    content: slugifyGrowthValue(input?.content, 80),
  }
}

export function parseAttribution(params: URLSearchParams | Record<string, string | null>): GrowthAttribution {
  const get = (key: string) => (typeof (params as URLSearchParams).get === 'function'
    ? (params as URLSearchParams).get(key)
    : (params as Record<string, string | null>)[key])
  return sanitizeAttribution({
    source: get('utm_source'),
    medium: get('utm_medium'),
    campaign: get('utm_campaign'),
    content: get('utm_content'),
  })
}

export function hasAttribution(attribution: GrowthAttribution) {
  return !!(attribution.source || attribution.medium || attribution.campaign || attribution.content)
}

/** Keep only the public marketing paths; strip any query string or fragment. */
export function sanitizeGrowthPath(input: unknown): string | null {
  if (typeof input !== 'string') return null
  const raw = input.split(/[?#]/)[0].trim()
  if (!raw.startsWith('/')) return null
  const path = raw.length > 1 ? raw.replace(/\/+$/g, '') : raw
  if (TRACKED_PATHS.has(path) || path.startsWith('/intake/')) return path.slice(0, 80)
  return null
}

/** Store the referrer hostname only — never the full referring URL. */
export function sanitizeReferrerHost(input: unknown): string | null {
  if (typeof input !== 'string' || !input.trim()) return null
  try {
    const host = new URL(input).hostname.toLowerCase()
    return /^[a-z0-9.-]+$/.test(host) ? host.slice(0, 80) : null
  } catch {
    return null
  }
}

export function sanitizeGrowthEvent(input: GrowthEventInput) {
  const event = EVENT_NAMES.has(input.event) ? input.event as GrowthEventName : null
  const path = sanitizeGrowthPath(input.path)
  if (!event || !path) return null
  return {
    event,
    path,
    ...sanitizeAttribution(input),
    referrerHost: sanitizeReferrerHost(input.referrer),
  }
}

/** Build a shareable tracked link from a base URL, path, and attribution. */
export function buildTrackedLink(base: string, path: string, attribution: Partial<GrowthAttribution>, extra?: Record<string, string>) {
  const cleanPath = path.startsWith('/') ? path : `/${path}`
  let url: URL
  try {
    url = new URL(cleanPath, base.endsWith('/') ? base : `${base}/`)
  } catch {
    return cleanPath
  }
  const clean = sanitizeAttribution(attribution)
  if (clean.source) url.searchParams.set('utm_source', clean.source)
  if (clean.medium) url.searchParams.set('utm_medium', clean.medium)
  if (clean.campaign) url.searchParams.set('utm_campaign', clean.campaign)
  if (clean.content) url.searchParams.set('utm_content', clean.content)
  for (const [key, value] of Object.entries(extra || {})) {
    if (value) url.searchParams.set(key, value)
  }
  return url.toString()
}

/** Percentage with one decimal place, or null when the denominator is zero. */
export function conversionPercent(numerator: number, denominator: number) {
  if (!Number.isFinite(numerator) || !Number.isFinite(denominator) || denominator <= 0) return null
  return Math.round((numerator / denominator) * 1000) / 10
}
