import { NextResponse } from 'next/server'
import { guard } from '@/lib/authz-server'
import { consumeRateLimit } from '@/lib/rate-limit'
import { startCopilotRun, type CopilotMessage } from '@/lib/agents/copilot'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function POST(request: Request) {
  const allowed = await guard('view_assigned_tickets')
  if (!allowed.ok) return allowed.response
  const { user } = allowed

  const body = await request.json().catch(() => null)
  const raw = Array.isArray(body?.messages) ? body.messages : []
  const messages: CopilotMessage[] = raw
    .filter((m: { role?: unknown; content?: unknown }) => (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
    .slice(-16)
    .map((m: { role: string; content: string }) => ({ role: m.role as 'user' | 'assistant', content: m.content.slice(0, 3000) }))
  if (!messages.length || messages[messages.length - 1].role !== 'user') {
    return NextResponse.json({ error: 'Send at least one message.' }, { status: 400 })
  }

  const limit = await consumeRateLimit(`agent:copilot:${user.id}`, 20, 3600)
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Copilot rate limit reached. Please wait a little and try again.' }, { status: 429 })
  }

  const context = (body?.context && typeof body.context === 'object' ? body.context : {}) as { page?: unknown; ticketId?: unknown }
  try {
    const started = await startCopilotRun({
      messages,
      user,
      context: {
        page: typeof context.page === 'string' ? context.page.slice(0, 60) : null,
        ticketId: typeof context.ticketId === 'string' || typeof context.ticketId === 'number' ? context.ticketId : null,
      },
    })
    if (!started.ok) {
      return NextResponse.json({ error: 'Copilot unavailable right now.', reason: started.reason }, { status: 503 })
    }
    return started.result.toUIMessageStreamResponse()
  } catch (error) {
    logError('Copilot failed:')
    return NextResponse.json({ error: 'Copilot unavailable right now.' }, { status: 503 })
  }
}
