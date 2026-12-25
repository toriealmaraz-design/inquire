import { NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getUser, landingPathFor } from '@/lib/auth'
import { defaultOperationsConfig, loadOperationsConfig } from '@/lib/operations'
import { POLICY_COOKIE, idleMinutesForTier, signPolicy, verifyPolicy } from '@/lib/session-policy'
import { safePath } from '@/lib/safe-path'
import { principalOf } from '@/lib/authz'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function tierOf(role: string | null | undefined): 'owner' | 'admin' | 'specialist' | 'agent' {
  const principal = principalOf(role)
  return principal === 'none' ? 'agent' : principal
}

/**
 * Post-OAuth landing. Runs in a fresh request so the exchanged session cookies
 * are readable, resolves the role-aware landing page, and writes the signed
 * idle policy (honouring "Stay signed in" for specialist/agent tiers).
 */
export async function GET(request: Request) {
  const url = new URL(request.url)
  const to = safePath(url.searchParams.get('to'), '/dashboard')
  const stay = url.searchParams.get('stay') === '1'
  const user = await getUser()

  if (!user) {
    const signin = new URL('/auth/signin', url.origin)
    signin.searchParams.set('redirectTo', to)
    return NextResponse.redirect(signin)
  }

  const fallback = landingPathFor(user)
  let path = to
  if (path === '/' || path.startsWith('/auth/')) path = fallback

  const operations = await loadOperationsConfig().catch(() => defaultOperationsConfig)
  const minutes = idleMinutesForTier(tierOf(user.role), operations, stay)

  const cookieStore = await cookies()
  const existing = await verifyPolicy(cookieStore.get(POLICY_COOKIE)?.value)
  const effective = existing ? (stay ? Math.max(existing, minutes) : existing) : minutes
  if (existing === null || (stay && effective > existing)) {
    const value = await signPolicy(effective)
    if (value) {
      cookieStore.set(POLICY_COOKIE, value, {
        httpOnly: true,
        sameSite: 'lax',
        secure: process.env.NODE_ENV === 'production',
        path: '/',
        maxAge: effective * 60,
      })
    }
  }

  return NextResponse.redirect(new URL(path, url.origin))
}
