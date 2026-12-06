import { NextResponse } from 'next/server'
import { runMorningDigest } from '@/lib/agents/digest'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** Daily 07:30 GMT digest (vercel.json). Requires CRON_SECRET like the deadline sweep. */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }
  const outcome = await runMorningDigest()
  if (!outcome.ok) {
    return NextResponse.json({ ok: false, reason: outcome.reason }, { status: 503 })
  }
  return NextResponse.json({ ok: true, digestDate: outcome.digestDate, delivered: outcome.delivered })
}
