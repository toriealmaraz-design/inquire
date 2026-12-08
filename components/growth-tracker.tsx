'use client'

import { useEffect } from 'react'
import { usePathname } from 'next/navigation'
import {
  GROWTH_ATTRIBUTION_DAYS,
  GROWTH_ATTRIBUTION_KEY,
  hasAttribution,
  parseAttribution,
  sanitizeAttribution,
  sanitizeGrowthPath,
  type GrowthAttribution,
} from '@/lib/growth-core'

const MAX_AGE_MS = GROWTH_ATTRIBUTION_DAYS * 86_400_000

function readStoredAttribution(): GrowthAttribution {
  const empty = { source: '', medium: '', campaign: '', content: '' }
  try {
    const saved = JSON.parse(localStorage.getItem(GROWTH_ATTRIBUTION_KEY) || 'null')
    if (!saved || typeof saved.at !== 'number' || Date.now() - saved.at >= MAX_AGE_MS) return empty
    return sanitizeAttribution(saved)
  } catch {
    return empty
  }
}

/**
 * First-party growth tracking (Stage G): remembers campaign parameters for
 * 30 days in this browser only, and sends one page_view per public marketing
 * path per session. No cookies, no session ids, and no personal data leave
 * the browser beyond the campaign labels and page path.
 */
export function GrowthTracker() {
  const pathname = usePathname() || '/'

  useEffect(() => {
    const path = sanitizeGrowthPath(pathname)
    if (!path) return

    const fromUrl = parseAttribution(new URLSearchParams(window.location.search))
    const stored = readStoredAttribution()
    const attribution: GrowthAttribution = {
      source: fromUrl.source || stored.source,
      medium: fromUrl.medium || stored.medium,
      campaign: fromUrl.campaign || stored.campaign,
      content: fromUrl.content || stored.content,
    }
    if (hasAttribution(fromUrl)) {
      try {
        localStorage.setItem(GROWTH_ATTRIBUTION_KEY, JSON.stringify({ ...attribution, at: Date.now() }))
      } catch {}
    }

    const seenKey = `gnx_growth_seen:${path}`
    try {
      if (sessionStorage.getItem(seenKey)) return
      sessionStorage.setItem(seenKey, '1')
    } catch {}

    const body = JSON.stringify({
      event: 'page_view',
      path,
      ...attribution,
      referrer: document.referrer || null,
    })
    try {
      const blob = new Blob([body], { type: 'application/json' })
      if (navigator.sendBeacon('/api/growth/event', blob)) return
    } catch {}
    fetch('/api/growth/event', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body,
      keepalive: true,
    }).catch(() => {})
  }, [pathname])

  return null
}
