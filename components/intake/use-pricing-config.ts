'use client'

import { useEffect, useState } from 'react'
import type { PublicPricingConfig } from './pricing'

let cached: PublicPricingConfig | undefined
let pending: Promise<PublicPricingConfig | undefined> | null = null

function load(): Promise<PublicPricingConfig | undefined> {
  if (cached) return Promise.resolve(cached)
  if (!pending) {
    pending = fetch('/api/pricing')
      .then((response) => (response.ok ? response.json() : null))
      .then((data) => {
        cached = (data && typeof data === 'object' ? data : undefined) as PublicPricingConfig | undefined
        return cached
      })
      .catch(() => undefined)
      .finally(() => { pending = null })
  }
  return pending
}

/**
 * Editable pricing from Settings via /api/pricing. Returns undefined until
 * loaded (callers fall back to the static defaults in pricing.ts), and
 * undefined forever if the request fails.
 */
export function usePricingConfig(): PublicPricingConfig | undefined {
  const [config, setConfig] = useState<PublicPricingConfig | undefined>(() => cached)
  useEffect(() => {
    let alive = true
    load().then((data) => { if (alive) setConfig(data) })
    return () => { alive = false }
  }, [])
  return config
}
