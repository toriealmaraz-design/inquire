import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { agentSuggestions, submissions, users } from '@/lib/db/schema'
import type { AppUser } from '@/lib/auth'
import { can, principalOf } from '@/lib/authz'
import { audit } from '@/lib/audit'
import { recordTicketEvent } from '@/lib/ticket-events'
import { dueDateFrom } from '@/lib/deadlines'
import { detectSelfReferral } from '@/lib/self-referral'
import { isTicketStatus } from '@/lib/ticket-status'
import { clientCodeFor } from '@/lib/agents/triage'
import { fillCanned } from '@/lib/canned'

export type CopilotActionType = 'assign' | 'status' | 'draft_reply'

export type CopilotProposal = {
  proposalId: number
  actionType: CopilotActionType
  ticketId: string
  submissionId: number
  title: string
  changes: string[]
  affected: string
  draftText?: string
}

async function loadTicket(ref: string | number) {
  const rows = typeof ref === 'number'
    ? await db.select().from(submissions).where(eq(submissions.id, ref)).limit(1)
    : await db.select().from(submissions).where(eq(submissions.ticketId, ref.toUpperCase())).limit(1)
  return rows[0] || null
}

function canAccessTicket(user: AppUser, ticket: { assignedTo: number | null }): boolean {
  if (principalOf(user.role) === 'specialist') return ticket.assignedTo === user.id
  return can(user.role, 'view_all_tickets')
}

/**
 * Create a pending proposed action. Nothing is changed on the ticket —
 * execution happens only in confirmAction, after a human confirms.
 */
export async function proposeAction(user: AppUser, input: {
  actionType: CopilotActionType
  ticketRef: string | number
  specialistId?: number | null
  status?: string | null
  templateTitle?: string | null
}): Promise<{ ok: true; proposal: CopilotProposal } | { ok: false; error: string }> {
  const ticket = await loadTicket(input.ticketRef)
  if (!ticket) return { ok: false, error: 'Ticket not found.' }
  if (!canAccessTicket(user, ticket)) return { ok: false, error: 'not_found' }

  const changes: string[] = []
  let draftText: string | undefined

  if (input.actionType === 'assign') {
    if (!can(user.role, 'manage_tickets')) return { ok: false, error: 'not_permitted' }
    const specialistId = Number(input.specialistId)
    if (!Number.isInteger(specialistId) || specialistId < 1) return { ok: false, error: 'Choose a specialist to assign.' }
    const [person] = await db.select({ id: users.id, name: users.name, status: users.status }).from(users).where(eq(users.id, specialistId)).limit(1)
    if (!person || person.status !== 'active') return { ok: false, error: 'That specialist is not active.' }
    changes.push(`Assign to ${person.name}`, `Status becomes Assigned (deadline from urgency)`)
  } else if (input.actionType === 'status') {
    if (!isTicketStatus(input.status)) return { ok: false, error: 'Choose a valid status.' }
    if (principalOf(user.role) === 'specialist' && /paid|cancel/i.test(input.status)) {
      return { ok: false, error: 'Only an admin can mark a ticket paid or cancelled.' }
    }
    if (!can(user.role, 'manage_tickets') && principalOf(user.role) !== 'specialist') {
      return { ok: false, error: 'not_permitted' }
    }
    changes.push(`Status: ${ticket.status || '—'} → ${input.status}`)
  } else if (input.actionType === 'draft_reply') {
    const { cannedReplies } = await import('@/lib/db/schema')
    const { asc } = await import('drizzle-orm')
    let templates: { title: string; body: string }[] = []
    try {
      const rows = await db.select().from(cannedReplies).orderBy(asc(cannedReplies.sort), asc(cannedReplies.id))
      templates = rows.filter((r) => r.isActive).map((r) => ({ title: r.title, body: r.body }))
    } catch {}
    if (!templates.length) {
      const { DEFAULT_CANNED_REPLIES } = await import('@/lib/canned')
      templates = DEFAULT_CANNED_REPLIES
    }
    const template = templates.find((t) => t.title === input.templateTitle) || templates[0]
    if (!template) return { ok: false, error: 'No canned reply templates available.' }
    draftText = fillCanned(template.body, {
      clientCode: clientCodeFor(ticket.clientContact, ticket.id),
      ticketId: ticket.ticketId,
      price: ticket.priceGhs,
      deadline: ticket.dueAt ? new Date(ticket.dueAt).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) : null,
    })
    changes.push(`Draft reply using “${template.title}” (nothing is sent — confirm to copy it)`)
  } else {
    return { ok: false, error: 'Unknown action type.' }
  }

  const payload = {
    actionType: input.actionType,
    ticketId: ticket.ticketId,
    specialistId: input.actionType === 'assign' ? Number(input.specialistId) : null,
    status: input.actionType === 'status' ? input.status : null,
    templateTitle: input.actionType === 'draft_reply' ? (input.templateTitle || null) : null,
    draftText: draftText || null,
    changes,
  }

  const [row] = await db.insert(agentSuggestions).values({
    agent: 'copilot',
    submissionId: ticket.id,
    kind: 'copilot_action',
    payload,
    status: 'pending',
    createdBy: user.id,
  }).returning({ id: agentSuggestions.id })

  return {
    ok: true,
    proposal: {
      proposalId: row.id,
      actionType: input.actionType,
      ticketId: ticket.ticketId,
      submissionId: ticket.id,
      title: `Proposed: ${changes[0] || input.actionType}`,
      changes,
      affected: ticket.ticketId,
      draftText,
    },
  }
}

/**
 * Confirm (or dismiss) a proposal exactly once: the pending→executed
 * flip is atomic, so a double-confirm returns already_decided.
 */
export async function confirmAction(user: AppUser, proposalId: number, decision: 'confirm' | 'dismiss') {
  const [proposal] = await db.select().from(agentSuggestions).where(eq(agentSuggestions.id, proposalId)).limit(1)
  if (!proposal || proposal.kind !== 'copilot_action' || !proposal.submissionId) return { ok: false as const, reason: 'not_found' }
  if (proposal.status !== 'pending') return { ok: false as const, reason: 'already_decided' }

  const claimed = await db.update(agentSuggestions)
    .set({ status: decision === 'confirm' ? 'executed' : 'dismissed', decidedBy: user.id, decidedAt: new Date() })
    .where(and(eq(agentSuggestions.id, proposalId), eq(agentSuggestions.status, 'pending')))
    .returning({ id: agentSuggestions.id })
  if (!claimed.length) return { ok: false as const, reason: 'already_decided' }

  const payload = proposal.payload as {
    actionType: CopilotActionType
    specialistId?: number | null
    status?: string | null
    draftText?: string | null
    changes?: string[]
  }

  if (decision === 'dismiss') {
    return { ok: true as const, status: 'dismissed' as const }
  }

  const [ticket] = await db.select().from(submissions).where(eq(submissions.id, proposal.submissionId)).limit(1)
  if (!ticket) return { ok: false as const, reason: 'not_found' }

  if (payload.actionType === 'draft_reply') {
    return { ok: true as const, status: 'executed' as const, draftText: payload.draftText || '' }
  }

  const updates: Partial<typeof submissions.$inferInsert> = {}
  const changes: string[] = []

  if (payload.actionType === 'assign' && payload.specialistId) {
    const [person] = await db.select({ id: users.id, name: users.name, status: users.status }).from(users).where(eq(users.id, payload.specialistId)).limit(1)
    if (!person || person.status !== 'active') return { ok: false as const, reason: 'specialist_inactive' }
    if (ticket.assignedTo !== person.id) {
      updates.assignedTo = person.id
      updates.assignedAt = new Date()
      if (!ticket.dueAt) updates.dueAt = dueDateFrom(ticket.urgency)
      if (!ticket.status || /pending quote|quoted/i.test(ticket.status)) updates.status = 'Assigned'
      changes.push('assignment')
      await recordTicketEvent({ submissionId: ticket.id, actor: user, type: 'assigned', fromValue: ticket.assignedTo, toValue: person.name })
      const selfRef = await detectSelfReferral({ referredBy: ticket.referredBy, assignedTo: person.id, clientContact: ticket.clientContact }).catch(() => null)
      if (selfRef) {
        updates.selfReferralFlag = true
        updates.selfReferralReason = selfRef
        await recordTicketEvent({ submissionId: ticket.id, actor: user, type: 'self_referral', detail: selfRef })
      }
    }
  }

  if (payload.actionType === 'status' && payload.status && isTicketStatus(payload.status)) {
    if (principalOf(user.role) === 'specialist' && ticket.assignedTo !== user.id) {
      return { ok: false as const, reason: 'forbidden' }
    }
    if (payload.status !== ticket.status) {
      updates.status = payload.status
      changes.push('status')
      await recordTicketEvent({ submissionId: ticket.id, actor: user, type: 'status', fromValue: ticket.status, toValue: payload.status })
    }
  }

  if (Object.keys(updates).length) {
    await db.update(submissions).set(updates).where(eq(submissions.id, ticket.id))
  }
  await audit({
    actor: user,
    action: 'ticket.update',
    entity: 'submission',
    entityId: ticket.id,
    detail: { changes, viaCopilot: true, proposalId },
  })

  return { ok: true as const, status: 'executed' as const, applied: changes }
}

