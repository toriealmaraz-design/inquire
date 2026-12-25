import { NextResponse } from 'next/server'
import { getUser, landingPathFor } from '@/lib/auth'
import { defaultOperationsConfig, loadOperationsConfig } from '@/lib/operations'
import { DEFAULT_IDLE_MINUTES, POLICY_COOKIE, idleMinutesForTier, signPolicy, verifyPolicy } from '@/lib/session-policy'
import { safePath } from '@/lib/safe-path'
import { principalOf } from '@/lib/authz'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function tierOf(role: string | null | undefined): 'owner' | 'admin' | 'specialist' | 'agent' {
  const principal = principalOf(role)
  return principal === 'none' ? 'agent' : principal
}

/**
 * Resolves where a signed-in user should land and, when needed, writes the
 * signed idle-policy cookie. Called by the sign-in page and the one-shot
 * `SessionLanding` redirect on public pages.
 */
export async function GET(request: Request) {
  const url = new URL(request.url)

  // The sign-in form asks whether "Stay signed in" is worth showing. This is
  // configuration, not personal data, so it is answered before auth.
  if (url.searchParams.get('meta') === '1') {
    const operations = await loadOperationsConfig().catch(() => defaultOperationsConfig)
    return NextResponse.json({
      extendedEnabled: operations.specialistIdleMinutes > DEFAULT_IDLE_MINUTES || operations.agentIdleMinutes > DEFAULT_IDLE_MINUTES,
      maxDays: 7,
    })
  }

  const user = await getUser()
  if (!user) return NextResponse.json({ error: 'Sign in required.' }, { status: 401 })

  const operations = await loadOperationsConfig().catch(() => defaultOperationsConfig)
  const stay = url.searchParams.get('stay') === '1'
  const minutes = idleMinutesForTier(tierOf(user.role), operations, stay)

  const existing = await verifyPolicy(request.headers.get('cookie') ? readCookie(request.headers.get('cookie')!, POLICY_COOKIE) : null)
  // Never downgrade a session that already earned a longer policy; a plain
  // revisit (stay=0) simply keeps the current one.
  const effective = existing ? (stay ? Math.max(existing, minutes) : existing) : minutes

  const requested = url.searchParams.get('redirectTo')
  const fallback = landingPathFor(user)
  let path = safePath(requested, fallback)
  // Never bounce back to a public-only page (that would loop through SessionLanding).
  if (path === '/' || path.startsWith('/auth/')) path = fallback

  const response = NextResponse.json({ path, minutes: effective })
  if (existing === null || (stay && effective > existing)) {
    const value = await signPolicy(effective)
    if (value) {
      response.cookies.set(POLICY_COOKIE, value, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: effective * 60,
      })
    }
  }
  return response
}

function readCookie(header: string, name: string): string | null {
  for (const part of header.split(';')) {
    const [key, ...rest] = part.trim().split('=')
    if (key === name) return decodeURIComponent(rest.join('='))
  }
  return null
}
