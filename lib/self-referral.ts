import { eq, inArray } from 'drizzle-orm'
import { db } from '@/lib/db'
import { payoutDetails, users } from '@/lib/db/schema'
import { logError } from '@/lib/log'

const keyOf = (value: string | null | undefined) => {
  const digits = (value || '').replace(/\D/g, '')
  return digits.length > 9 ? digits.slice(-9) : digits
}

/**
 * Suspected self-referral: the client contact matches the referrer's own
 * phone/payout number, or referrer and assignee share a payout number.
 * Returns a short admin-facing reason, or null. Flagged tickets are
 * excluded from the payout batch until an admin clears the flag.
 */
export async function detectSelfReferral(input: {
  referredBy: number | null
  assignedTo: number
  clientContact: string | null
}): Promise<string | null> {
  if (!input.referredBy || input.referredBy === input.assignedTo) return null
  try {
    return await detectSelfReferralInner(input)
  } catch (error) {
    logError('Self-referral check failed (ignored):')
    return null
  }
}

async function detectSelfReferralInner(input: {
  referredBy: number | null
  assignedTo: number
  clientContact: string | null
}): Promise<string | null> {
  const { referredBy, assignedTo, clientContact } = input
  if (!referredBy || referredBy === assignedTo) return null

  const [referrer] = await db.select({ profile: users.profile }).from(users).where(eq(users.id, referredBy)).limit(1)
  const payouts = await db.select({ userId: payoutDetails.userId, number: payoutDetails.number })
    .from(payoutDetails).where(inArray(payoutDetails.userId, [referredBy, assignedTo]))
  const payoutByUser = new Map(payouts.map((p) => [p.userId, keyOf(p.number)]))

  const profile = (referrer?.profile && typeof referrer.profile === 'object' ? referrer.profile : {}) as Record<string, unknown>
  const referrerPhones = [profile.phone]
    .map((v) => keyOf(typeof v === 'string' ? v : null))
    .filter(Boolean)
  const referrerPayout = payoutByUser.get(referredBy) || ''
  const assigneePayout = payoutByUser.get(assignedTo) || ''
  const clientKey = keyOf(clientContact)

  if (clientKey && (referrerPhones.includes(clientKey) || (referrerPayout && referrerPayout === clientKey))) {
    return "Client contact matches the referrer's phone or payout number"
  }
  if (referrerPayout && assigneePayout && referrerPayout === assigneePayout) {
    return 'Referrer and assigned worker share a payout number'
  }
  return null
}
