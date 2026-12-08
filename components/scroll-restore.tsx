'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'

/**
 * Group 3 back-button support: remember scroll position per page in
 * sessionStorage and restore it when the browser Back button returns.
 */
export function ScrollRestore() {
  const pathname = usePathname() || '/'

  useEffect(() => {
    const key = `gnx_scroll:${pathname}`
    try {
      const nav = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined
      if (nav?.type === 'back_forward') {
        const saved = sessionStorage.getItem(key)
        if (saved) {
          const y = Number(saved)
          requestAnimationFrame(() => window.scrollTo(0, y))
        }
      }
    } catch {}
    let ticking = false
    const save = () => {
      if (ticking) return
      ticking = true
      requestAnimationFrame(() => {
        ticking = false
        try { sessionStorage.setItem(key, String(window.scrollY)) } catch {}
      })
    }
    window.addEventListener('scroll', save, { passive: true })
    window.addEventListener('beforeunload', save)
    return () => {
      window.removeEventListener('scroll', save)
      window.removeEventListener('beforeunload', save)
    }
  }, [pathname])

  return null
}
