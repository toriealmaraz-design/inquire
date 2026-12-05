import { NextResponse } from 'next/server'
import { loadPricingConfig } from '@/lib/quote'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Public pricing config for the landing teaser and intake estimator.
 * Rates are already shown publicly in the estimator; this exposes nothing
 * secret — it only returns the sanitized rates/levels/deadlines from
 * Settings so public estimates match admin quotes.
 */
export async function GET() {
  const pricingConfig = await loadPricingConfig()
  return NextResponse.json(pricingConfig, {
    headers: { 'Cache-Control': 'public, max-age=300, stale-while-revalidate=3600' },
  })
}
