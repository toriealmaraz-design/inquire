import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'
import { clientIp } from '@/lib/audit'
import { isPlausibleEmail, normalizeEmail } from '@/lib/email-normalize'
import { consumeRateLimit } from '@/lib/rate-limit'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Group 2 password reset request. Always answers the same generic success
 * whether or not the email belongs to an account, and silently drops
 * over-limit requests, so the response never reveals account existence.
 * The emailed link lands on /auth/reset, which verifies the single-use,
 * expiring token server-side (works in any browser — no PKCE verifier
 * needs to match the browser that asked).
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const email = normalizeEmail(body?.email)
  const generic = NextResponse.json({ ok: true })
  if (!isPlausibleEmail(email)) return generic

  const ip = clientIp(request) || 'unknown'
  const [byIp, byEmail] = await Promise.all([
    consumeRateLimit(`reset:ip:${ip}`, 5, 3600),
    consumeRateLimit(`reset:email:${email}`, 5, 3600),
  ])
  if (!byIp.allowed || !byEmail.allowed) return generic

  try {
    const supabase = await createClient()
    await supabase.auth.resetPasswordForEmail(email, {
      redirectTo: `${new URL(request.url).origin}/auth/reset`,
    })
  } catch (error) {
    logError('Password reset request failed:')
  }
  return generic
}
