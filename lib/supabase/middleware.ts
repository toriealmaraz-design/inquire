import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

/** Idle sessions expire after 30 minutes without an authenticated request. */
export const IDLE_TIMEOUT_MS = 30 * 60 * 1000
const ACTIVITY_COOKIE = 'gn_active_at'

function isApi(pathname: string) {
  return pathname.startsWith('/api/')
}

function sessionExpired(request: NextRequest) {
  if (isApi(request.nextUrl.pathname)) {
    const response = NextResponse.json(
      { error: 'Your session expired after 30 minutes of inactivity. Sign in again.', code: 'session_expired' },
      { status: 401 },
    )
    response.cookies.delete(ACTIVITY_COOKIE)
    return response
  }
  const url = request.nextUrl.clone()
  url.pathname = '/auth/signin'
  url.search = ''
  url.searchParams.set('expired', '1')
  url.searchParams.set('redirectTo', request.nextUrl.pathname)
  const response = NextResponse.redirect(url)
  response.cookies.delete(ACTIVITY_COOKIE)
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
      return NextResponse.json({ error: 'Sign in required.', code: 'unauthenticated' }, { status: 401 })
    }
    const url = request.nextUrl.clone()
    url.pathname = '/auth/signin'
    url.search = ''
    url.searchParams.set('redirectTo', request.nextUrl.pathname)
    return NextResponse.redirect(url)
  }

  if (isProtected && user) {
    // Sliding idle timeout. The cookie is refreshed by any authenticated request.
    const last = Number(request.cookies.get(ACTIVITY_COOKIE)?.value || 0)
    if (last && Date.now() - last > IDLE_TIMEOUT_MS) {
      try {
        await supabase.auth.signOut()
      } catch {
        // Clearing our cookie is enough to force a fresh sign-in.
      }
      return sessionExpired(request)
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
          url.searchParams.set('redirectTo', request.nextUrl.pathname)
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
      maxAge: IDLE_TIMEOUT_MS / 1000,
    })
  }

  return supabaseResponse
}
