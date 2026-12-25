import { NextResponse } from 'next/server'
import { clientIp } from '@/lib/audit'
import { recordGrowthEvent } from '@/lib/growth'
import { sanitizeGrowthEvent } from '@/lib/growth-core'
import { consumeRateLimit } from '@/lib/rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const str = (value: unknown, max: number) => (typeof value === 'string' ? value.slice(0, max) : '')

/**
 * Public beacon for first-party funnel events. Accepts only allowlisted
 * events/paths and campaign labels (sanitised in lib/growth-core.ts); no IP
 * addresses or personal data are stored. Rate-limited per IP.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return NextResponse.json({ ok: false }, { status: 400 })

  const candidate = {
    event: str(body.event, 32),
    path: str(body.path, 120),
    source: str(body.source, 80),
    medium: str(body.medium, 40),
    campaign: str(body.campaign, 120),
    content: str(body.content, 80),
    referrer: str(body.referrer, 300) || null,
  }
  if (!sanitizeGrowthEvent(candidate)) return NextResponse.json({ ok: false }, { status: 400 })

  const ip = clientIp(request) || 'unknown'
  const limit = await consumeRateLimit(`growth:event:${ip}`, 180, 3600)
  if (!limit.allowed) return NextResponse.json({ ok: false }, { status: 429 })

  const stored = await recordGrowthEvent(candidate)
  return NextResponse.json({ ok: stored })
}
