import { NextResponse } from 'next/server'
import { asc, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { users } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { consumeRateLimit } from '@/lib/rate-limit'
import { latestTriageSuggestions, runTriageSuggestion } from '@/lib/agents/triage'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const allowed = await guard('manage_tickets')
  if (!allowed.ok) return allowed.response
  const id = Number((await context.params).id)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid ticket.' }, { status: 400 })

  const [suggestions, assignable] = await Promise.all([
    latestTriageSuggestions(id, 5).catch(() => []),
    db.select({ id: users.id, name: users.name, email: users.email, role: users.role })
      .from(users)
      .where(eq(users.status, 'active'))
      .orderBy(asc(users.name))
      .catch(() => []),
  ])
  const assignableStaff = (assignable as { id: number; name: string; email: string; role: string | null }[])
    .filter((u) => ['field_specialist', 'super_admin', 'admin', 'academic_lead', 'it_graphics_lead'].includes(u.role || ''))
  return NextResponse.json({ suggestions, assignable: assignableStaff })
}

export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const allowed = await guard('manage_tickets')
  if (!allowed.ok) return allowed.response
  const { user } = allowed
  const id = Number((await context.params).id)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid ticket.' }, { status: 400 })

  const limit = await consumeRateLimit(`agent:triage:${user.id}`, 10, 3600)
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Triage run limit reached for now. Try again shortly.' }, { status: 429 })
  }

  const outcome = await runTriageSuggestion(id, { actorUserId: user.id })
  if (!outcome.ok) {
    const message = outcome.reason === 'no_key'
      ? 'Triage unavailable: no AI API key is configured (Agents page).'
      : outcome.reason === 'budget_exceeded'
        ? 'Triage unavailable: monthly agent spend cap reached.'
        : outcome.reason === 'not_found'
          ? 'Ticket not found.'
          : 'Triage unavailable right now. The ticket is unaffected.'
    return NextResponse.json({ error: message, reason: outcome.reason }, { status: outcome.reason === 'not_found' ? 404 : 503 })
  }
  const suggestions = await latestTriageSuggestions(id, 1)
  return NextResponse.json({ suggestion: suggestions[0] ?? null })
}
