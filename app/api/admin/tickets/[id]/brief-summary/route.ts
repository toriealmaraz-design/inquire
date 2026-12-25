import { NextResponse } from 'next/server'
import { eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { submissions } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { consumeRateLimit } from '@/lib/rate-limit'
import { runBriefSummary } from '@/lib/agents/helper'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'
export const maxDuration = 60

/** Specialist helper: brief checklist summary. Specialists may run it only on their own tickets. */
export async function POST(_request: Request, context: { params: Promise<{ id: string }> }) {
  const allowed = await guard('view_assigned_tickets')
  if (!allowed.ok) return allowed.response
  const { user, principal } = allowed

  const id = Number((await context.params).id)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid ticket.' }, { status: 400 })

  if (principal === 'specialist') {
    const [ticket] = await db.select({ assignedTo: submissions.assignedTo }).from(submissions).where(eq(submissions.id, id)).limit(1)
    if (!ticket) return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 })
    if (ticket.assignedTo !== user.id) {
      return NextResponse.json({ error: 'This ticket is not assigned to you.' }, { status: 403 })
    }
  }

  const limit = await consumeRateLimit(`agent:helper:${user.id}`, 10, 3600)
  if (!limit.allowed) {
    return NextResponse.json({ error: 'Summary limit reached for now. Please try again shortly.' }, { status: 429 })
  }

  const outcome = await runBriefSummary({ submissionId: id, user })
  if (!outcome.ok) {
    const message = outcome.reason === 'not_found'
      ? 'Ticket not found.'
      : 'Suggestion unavailable — check Agents settings (key, switches, cap).'
    return NextResponse.json({ error: message, reason: outcome.reason }, { status: outcome.reason === 'not_found' ? 404 : 503 })
  }
  return NextResponse.json({ text: outcome.text })
}
