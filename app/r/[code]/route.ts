import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { referralClicks, users } from '@/lib/db/schema'
import { clientIp } from '@/lib/audit'
import { consumeRateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Public referral link: records the click (approved referrers only), then sends the visitor to intake with ?ref=. */
export async function GET(request: Request, context: { params: Promise<{ code: string }> }) {
  const code = ((await context.params).code || '').toUpperCase().slice(0, 20)
  const intake = new URL('/intake', request.url)
  try {
    const [owner] = await db.select({ id: users.id, referrerStatus: users.referrerStatus })
      .from(users).where(eq(users.referralCode, code)).limit(1)
    if (owner && owner.referrerStatus === 'approved') {
      const ip = clientIp(request) || 'unknown'
      const limit = await consumeRateLimit(`refclick:${ip}:${code}`, 10, 3600)
      if (limit.allowed) {
        await db.insert(referralClicks).values({ userId: owner.id, code })
      }
      intake.searchParams.set('ref', code)
    }
  } catch (error) {
    console.error('Referral click record failed:', error)
  }
  return NextResponse.redirect(intake, 302)
}
