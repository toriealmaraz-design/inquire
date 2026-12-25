import { createClient } from '@/lib/supabase/server'
import { NextResponse } from 'next/server'
import { logError } from '@/lib/log'
import { safePath } from '@/lib/safe-path'

export async function GET(request: Request) {
  const requestUrl = new URL(request.url)
  const { searchParams } = requestUrl
  const code = searchParams.get('code')
  const redirectTo = safePath(searchParams.get('redirectTo'))
  const stay = searchParams.get('stay') === '1' ? '1' : '0'
  const providerError = searchParams.get('error_description') || searchParams.get('error')

  const fail = (reason: string) => {
    const url = new URL('/auth/signin', requestUrl.origin)
    url.searchParams.set('error', reason)
    if (redirectTo !== '/dashboard') url.searchParams.set('redirectTo', redirectTo)
    return NextResponse.redirect(url)
  }

  if (providerError) return fail(providerError.slice(0, 200))
  if (!code) return fail('missing_code')

  const supabase = await createClient()
  const { error } = await supabase.auth.exchangeCodeForSession(code)

  if (error) {
    logError('OAuth code exchange failed:')
    return fail(/code verifier|pkce/i.test(error.message) ? 'pkce_mismatch' : 'callback_error')
  }

  const forwardedHost = request.headers.get('x-forwarded-host')
  const forwardedProto = request.headers.get('x-forwarded-proto') || 'https'
  const appOrigin = forwardedHost ? `${forwardedProto}://${forwardedHost}` : requestUrl.origin

  // Resolve the role-aware landing page and idle policy in a fresh request so
  // the exchanged session cookies are available to Supabase.
  const next = new URL('/auth/continue', appOrigin)
  next.searchParams.set('to', redirectTo)
  next.searchParams.set('stay', stay)
  return NextResponse.redirect(next)
}
