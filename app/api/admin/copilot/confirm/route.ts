import { NextResponse } from 'next/server'
import { guard } from '@/lib/authz-server'
import { confirmAction } from '@/lib/agents/copilot-actions'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/** Confirm or dismiss a copilot-proposed action. Executes at most once. */
export async function POST(request: Request) {
  const allowed = await guard('view_assigned_tickets')
  if (!allowed.ok) return allowed.response
  const { user } = allowed

  const body = await request.json().catch(() => null)
  const proposalId = Number(body?.proposalId)
  const decision = body?.decision === 'dismiss' ? 'dismiss' : body?.decision === 'confirm' ? 'confirm' : null
  if (!Number.isInteger(proposalId) || proposalId < 1 || !decision) {
    return NextResponse.json({ error: 'Send a proposalId and confirm or dismiss.' }, { status: 400 })
  }

  const outcome = await confirmAction(user, proposalId, decision)
  if (!outcome.ok) {
    const status = outcome.reason === 'already_decided' ? 409 : outcome.reason === 'not_found' ? 404 : 403
    const message = outcome.reason === 'already_decided'
      ? 'That proposal has already been decided.'
      : outcome.reason === 'not_found'
        ? 'Proposal not found.'
        : 'That action is not permitted for your role.'
    return NextResponse.json({ error: message, reason: outcome.reason }, { status })
  }
  return NextResponse.json({ ok: true, status: outcome.status, ...(outcome.ok && 'draftText' in outcome ? { draftText: outcome.draftText } : {}) })
}
