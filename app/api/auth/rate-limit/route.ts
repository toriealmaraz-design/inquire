import { NextResponse } from 'next/server'
import { clearRateLimit, consumeRateLimit } from '@/lib/rate-limit'
import { clientIp } from '@/lib/audit'

export const runtime = 'nodejs'

const WINDOW_SECONDS = 15 * 60
const MAX_ATTEMPTS = 5

function normaliseEmail(value: unknown) {
  return typeof value === 'string' ? value.trim().toLowerCase().slice(0, 255) : ''
}

/**
 * Called by the sign-in screen immediately before Supabase Auth. This is a
 * best-effort application-level throttle; Supabase's own auth limits still
 * apply to clients that bypass the UI.
 */
export async function POST(request: Request) {
  const body = await request.json().catch(() => ({}))
  const email = normaliseEmail(body?.email)
  const success = body?.action === 'success'
  const ip = clientIp(request) || 'unknown'
  const keys = [`signin:ip:${ip}`, email ? `signin:email:${email}` : null].filter((key): key is string => !!key)

  if (success) {
    await Promise.all(keys.map((key) => clearRateLimit(key)))
    return NextResponse.json({ ok: true })
  }

  let retryAfter = 0
  for (const key of keys) {
    const result = await consumeRateLimit(key, MAX_ATTEMPTS, WINDOW_SECONDS)
    if (!result.allowed) retryAfter = Math.max(retryAfter, result.retryAfterSeconds)
  }

  if (retryAfter > 0) {
    return NextResponse.json(
      { error: `Too many sign-in attempts. Try again in ${Math.ceil(retryAfter / 60)} minute(s).`, retryAfter },
      { status: 429, headers: { 'Retry-After': String(retryAfter) } },
    )
  }
  return NextResponse.json({ ok: true })
}
