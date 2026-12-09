import { NextResponse } from 'next/server'
import { runIntakeAgent, type IntakeMessage } from '@/lib/agents/intake'
import { clientIp } from '@/lib/audit'
import { consumeRateLimit } from '@/lib/rate-limit'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 30

export async function POST(request: Request) {
  const body = await request.json().catch(() => null)
  const raw = Array.isArray(body?.messages) ? body.messages : []
  const messages: IntakeMessage[] = raw
    .filter((m: { role?: unknown; content?: unknown }) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-12)
    .map((m: { role: string; content: string }) => ({ role: m.role as 'user' | 'assistant', content: m.content.slice(0, 2000) }))
  if (!messages.length || messages[messages.length - 1].role !== 'user') {
    return NextResponse.json({ error: 'Send at least one message.' }, { status: 400 })
  }

  const ip = clientIp(request) || 'unknown'
  const limit = await consumeRateLimit(`agent:intake:${ip}`, 30, 3600)
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Too many messages just now. Please try again shortly, or open Live Chat.' }, { status: 429, headers: { 'Retry-After': String(limit.retryAfterSeconds) } })
  }

  try {
    const outcome = await runIntakeAgent({ messages, ip, origin: new URL(request.url).origin })
    if (!outcome.ok) {
      return NextResponse.json({ error: 'agent_unavailable', reason: outcome.reason }, { status: 503 })
    }
    return outcome.response
  } catch (error) {
    logError('Intake agent failed:')
    return NextResponse.json({ error: 'agent_unavailable' }, { status: 503 })
  }
}
