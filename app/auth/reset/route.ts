import { NextResponse } from 'next/server'
import { createClient } from '@/lib/supabase/server'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Password-reset landing (Group 2). Handles both link shapes server-side:
 *  - token_hash + type=recovery (email-template links): verified with
 *    verifyOtp, which needs no browser-stored PKCE verifier, so the link
 *    works when opened on another device or in an in-app browser.
 *  - code (same-browser PKCE flow): exchanged for a session.
 * Success establishes the recovery session and continues to set-password;
 * anything else lands on sign-in with plain expired-link guidance.
 */
export async function GET(request: Request) {
  const requestUrl = new URL(request.url)
  const expired = () => {
    const url = new URL('/auth/signin', requestUrl.origin)
    url.searchParams.set('reset', 'expired')
    return NextResponse.redirect(url)
  }

  const tokenHash = requestUrl.searchParams.get('token_hash') || ''
  const typeParam = requestUrl.searchParams.get('type') || ''
  const code = requestUrl.searchParams.get('code') || ''
  if (!tokenHash && !code) return expired()

  const supabase = await createClient()
  if (tokenHash) {
    const type = (typeParam === 'recovery' ? 'recovery' : 'email') as 'recovery' | 'email'
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type })
    if (error) {
      console.error('Password reset link verification failed:', error.message)
      return expired()
    }
    return NextResponse.redirect(new URL('/auth/set-password', requestUrl.origin))
  }

  const { error } = await supabase.auth.exchangeCodeForSession(code)
  if (error) {
    console.error('Password reset code exchange failed:', error.message)
    return expired()
  }
  return NextResponse.redirect(new URL('/auth/set-password', requestUrl.origin))
}
