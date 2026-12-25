import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'
import { SUPABASE_COOKIE_OPTIONS } from './cookie-options'
import { DEFAULT_IDLE_MINUTES, MAX_IDLE_MINUTES, POLICY_COOKIE, verifyPolicy } from '@/lib/session-policy'

/** Default idle session for Owner/Admin. Specialists/agents may be raised in Owner settings. */
export const IDLE_TIMEOUT_MS = DEFAULT_IDLE_MINUTES * 60 * 1000
const ACTIVITY_COOKIE = 'gn_active_at'
// The activity cookie must outlive the longest allowed policy, otherwise its
// own expiry would erase the last-activity timestamp and silently skip the
// idle check. The timestamp check below still enforces the real timeout.
const ACTIVITY_MAX_AGE = MAX_IDLE_MINUTES * 60 * 2

function isApi(pathname: string) {
  return pathname.startsWith('/api/')
}

/** Copy Set-Cookie deletions made by supabase.auth.signOut() onto a new response. */
function copyCookies(from: NextResponse, to: NextResponse) {
  for (const cookie of from.cookies.getAll()) {
    to.cookies.set(cookie.name, cookie.value, cookie)
  }
  return to
}

/** Best-effort removal of stale Supabase auth cookies when no session exists. */
function clearAuthCookies(request: NextRequest, response: NextResponse) {
  for (const cookie of request.cookies.getAll()) {
    if (/^sb-.*-auth-token/.test(cookie.name)) {
      response.cookies.set(cookie.name, '', { path: '/', maxAge: 0, sameSite: 'lax', secure: process.env.NODE_ENV === 'production' })
    }
  }
  return response
}

function expiredPath(request: NextRequest) {
  return `${request.nextUrl.pathname}${request.nextUrl.search}`
}

function sessionExpired(request: NextRequest, signedOut: NextResponse) {
  if (isApi(request.nextUrl.pathname)) {
    const response = NextResponse.json(
      { error: 'Your session ended after a period of inactivity. Sign in to continue.', code: 'session_expired' },
      { status: 401 },
    )
    copyCookies(signedOut, response)
    response.cookies.delete(ACTIVITY_COOKIE)
    response.cookies.delete(POLICY_COOKIE)
    return response
  }
  const url = request.nextUrl.clone()
  url.pathname = '/auth/signin'
  url.search = ''
  url.searchParams.set('expired', '1')
  url.searchParams.set('redirectTo', expiredPath(request))
  const response = copyCookies(signedOut, NextResponse.redirect(url))
  response.cookies.delete(ACTIVITY_COOKIE)
  response.cookies.delete(POLICY_COOKIE)
  return response
}

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    return supabaseResponse
  }

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
    {
      cookieOptions: SUPABASE_COOKIE_OPTIONS,
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
        },
      },
    }
  )

  const { data: { user } } = await supabase.auth.getUser()

  const protectedPaths = ['/dashboard', '/agent', '/admin', '/onboarding', '/help', '/complaints', '/api/admin', '/api/submissions', '/api/settings', '/api/analytics']
  // Intake briefs are submitted by the public, so only the read/update
  // handlers on /api/submissions belong behind staff auth.
  const publicIntake = request.nextUrl.pathname === '/api/submissions' && request.method === 'POST'
  const isProtected = !publicIntake && protectedPaths.some(path => request.nextUrl.pathname.startsWith(path))

  if (isProtected && !user) {
    if (isApi(request.nextUrl.pathname)) {
      return clearAuthCookies(request, NextResponse.json({ error: 'Sign in required.', code: 'unauthenticated' }, { status: 401 }))
    }
    const url = request.nextUrl.clone()
    url.pathname = '/auth/signin'
    url.search = ''
    url.searchParams.set('redirectTo', expiredPath(request))
    return clearAuthCookies(request, NextResponse.redirect(url))
  }

  if (isProtected && user) {
    // Signed policy cookie (Owner settings) or the 30-minute default.
    const policyMinutes = (await verifyPolicy(request.cookies.get(POLICY_COOKIE)?.value)) ?? DEFAULT_IDLE_MINUTES
    const timeoutMs = policyMinutes * 60 * 1000

    // Sliding idle timeout. The activity cookie is refreshed by any authenticated request.
    const last = Number(request.cookies.get(ACTIVITY_COOKIE)?.value || 0)
    const now = Date.now()
    const futureDated = Number.isFinite(last) && last > now + 60_000
    if (Number.isFinite(last) && last > 0 && (futureDated || now - last > timeoutMs)) {
      try {
        await supabase.auth.signOut()
      } catch {
        // Clearing our cookies is enough to force a fresh sign-in.
      }
      return sessionExpired(request, supabaseResponse)
    }

    // Optional 2FA: if the account has a verified factor, require AAL2.
    if (!request.nextUrl.pathname.startsWith('/auth/mfa')) {
      try {
        const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
        if (data?.nextLevel === 'aal2' && data.currentLevel !== 'aal2') {
          if (isApi(request.nextUrl.pathname)) {
            return NextResponse.json({ error: 'Two-factor verification required.', code: 'mfa_required' }, { status: 403 })
          }
          const url = request.nextUrl.clone()
          url.pathname = '/auth/mfa'
          url.search = ''
          url.searchParams.set('redirectTo', expiredPath(request))
          return NextResponse.redirect(url)
        }
      } catch {
        // Older Supabase clients without MFA support should not block access.
      }
    }

    supabaseResponse.cookies.set(ACTIVITY_COOKIE, String(Date.now()), {
      httpOnly: true,
      sameSite: 'lax',
      secure: process.env.NODE_ENV === 'production',
      path: '/',
      maxAge: ACTIVITY_MAX_AGE,
    })
  }

  return supabaseResponse
}
