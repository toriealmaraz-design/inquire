'use client'

import { useEffect, useRef } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'

function hasLandedCookie() {
  return document.cookie.split('; ').some((part) => part.startsWith('gn_landed='))
}

function markLanded() {
  const secure = window.location.protocol === 'https:' ? '; Secure' : ''
  // Session cookie: no Max-Age/Expires, so a new browser session may land again.
  document.cookie = `gn_landed=1; Path=/; SameSite=Lax${secure}`
}

function sameSiteReferrer() {
  if (!document.referrer) return false
  try {
    return new URL(document.referrer).origin === window.location.origin
  } catch {
    return false
  }
}

function cameFromHistory() {
  try {
    const entry = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
    return entry?.type === 'back_forward'
  } catch {
    return false
  }
}

/**
 * Sends a signed-in visitor from the homepage or sign-in page to their landing
 * page exactly once per browser session. It deliberately does nothing when the
 * visit came from another page on this site (including Back/Forward), so the
 * browser Back button can never bounce between the public site and the portal.
 */
export function SessionLanding({ redirectTo }: { redirectTo?: string | null }) {
  const router = useRouter()
  const ran = useRef(false)

  useEffect(() => {
    if (ran.current) return
    ran.current = true
    if (hasLandedCookie() || cameFromHistory() || sameSiteReferrer()) return

    let cancelled = false
    const run = async () => {
      try {
        const supabase = createClient()
        // Reads the cookie locally; no network call for anonymous visitors.
        const { data } = await supabase.auth.getSession()
        if (cancelled || !data.session) return

        const query = new URLSearchParams()
        if (redirectTo) query.set('redirectTo', redirectTo)
        const qs = query.toString()
        const response = await fetch(`/api/auth/landing${qs ? `?${qs}` : ''}`, { headers: { Accept: 'application/json' } })
        if (!response.ok) return
        const body = (await response.json()) as { path?: string }
        if (cancelled || !body.path) return
        markLanded()
        // replace(), not push(): no extra history entry to trap the Back button.
        router.replace(body.path)
      } catch {
        // Auth not configured, or a network/database hiccup: leave the public page usable.
      }
    }
    void run()
    return () => { cancelled = true }
  }, [redirectTo, router])

  return null
}
