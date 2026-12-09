'use client'

import { useEffect, useRef } from 'react'

/**
 * Keeps a signed-in page in sync with the person's role. If the super admin
 * promotes, demotes, removes or reassigns them, the page reloads into the
 * right dashboard as soon as they come back to the tab or refocus it.
 */
export function RoleWatcher({ role, status, field }: { role?: string | null; status?: string | null; field?: string | null }) {
  const initial = useRef(`${role ?? ''}|${status ?? 'active'}|${field ?? ''}`)

  useEffect(() => {
    let stopped = false
    let lastChecked = 0
    // Role changes are rare, so check once on mount and then only when the
    // person returns to the tab — no background polling while idle or hidden.
    const check = async () => {
      if (stopped || document.visibilityState !== 'visible') return
      if (Date.now() - lastChecked < 60_000) return
      lastChecked = Date.now()
      try {
        const res = await fetch('/api/me', { cache: 'no-store' })
        if (!res.ok) return
        const me = await res.json()
        if (!me.signedIn) return window.location.assign('/auth/signin')
        const now = `${me.role ?? ''}|${me.status ?? 'active'}|${me.field ?? ''}`
        if (now !== initial.current) {
          stopped = true
          window.location.assign('/dashboard') // server routes them to the right place for the new role
        }
      } catch {}
    }
    void check()
    document.addEventListener('visibilitychange', check)
    window.addEventListener('focus', check)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', check)
      window.removeEventListener('focus', check)
    }
  }, [])

  return null
}
