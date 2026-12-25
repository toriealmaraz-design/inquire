import { NextResponse } from 'next/server'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { consumeRateLimit } from '@/lib/rate-limit'
import { runMorningDigest } from '@/lib/agents/digest'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** Manual digest run (admins) — same pipeline as the 07:30 GMT cron. */
export async function POST(request: Request) {
  const allowed = await guard('manage_settings')
  if (!allowed.ok) return allowed.response
  const { user } = allowed

  const limit = await consumeRateLimit(`agent:digest:${user.id}`, 5, 3600)
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Digest run limit reached for now.' }, { status: 429 })
  }

  const outcome = await runMorningDigest({ userId: user.id })
  if (!outcome.ok) {
    return NextResponse.json({ error: 'Digest unavailable right now. Check the Agents settings (key, switches, cap).', reason: outcome.reason }, { status: 503 })
  }
  await audit({ actor: user, action: 'agent.digest_run', entity: 'morning_digest', entityId: outcome.digestDate, detail: { delivered: outcome.delivered }, request })
  return NextResponse.json({ ok: true, digestDate: outcome.digestDate, content: outcome.content, delivered: outcome.delivered })
}
