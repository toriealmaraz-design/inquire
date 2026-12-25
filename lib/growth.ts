import { db } from '@/lib/db'
import { growthEvents } from '@/lib/db/schema'
import { sanitizeGrowthEvent, type GrowthEventInput } from '@/lib/growth-core'
import { logError } from '@/lib/log'

/**
 * Best-effort first-party growth event recording (Stage G). Never throws:
 * a missing §25 G table or a database outage must not break intake, the
 * referral redirect, or page rendering. Inputs are sanitised by
 * lib/growth-core.ts before anything is stored.
 */
export async function recordGrowthEvent(input: GrowthEventInput) {
  const event = sanitizeGrowthEvent(input)
  if (!event) return false
  try {
    await db.insert(growthEvents).values({
      event: event.event,
      path: event.path,
      source: event.source || null,
      medium: event.medium || null,
      campaign: event.campaign || null,
      content: event.content || null,
      referrerHost: event.referrerHost,
    })
    return true
  } catch (error) {
    logError('Growth event record failed:')
    return false
  }
}
