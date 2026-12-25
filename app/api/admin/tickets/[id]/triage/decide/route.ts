import { NextResponse } from 'next/server'
import { and, eq } from 'drizzle-orm'
import { db } from '@/lib/db'
import { agentSuggestions, submissions, users } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { recordTicketEvent } from '@/lib/ticket-events'
import { dueDateFrom } from '@/lib/deadlines'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'

type Payload = {
  lane?: string
  complexity?: string
  urgency?: string
  priceLow?: number
  priceHigh?: number
  specialistId?: number | null
  specialistName?: string | null
  missingInfo?: string[]
  integrityFlag?: boolean
  integrityReason?: string | null
  draftTemplateTitle?: string | null
  draftReply?: string | null
  estimatorApplied?: boolean
}

/**
 * Admin decision on a triage suggestion. Accept/edit applies specialist +
 * price (and integrity flag) through the same semantics as the drawer;
 * dismiss changes nothing on the ticket. All decisions are audited.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const allowed = await guard('manage_tickets')
  if (!allowed.ok) return allowed.response
  const { user } = allowed
  const id = Number((await context.params).id)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid ticket.' }, { status: 400 })

  const body = await request.json().catch(() => null)
  const suggestionId = Number(body?.suggestionId)
  const action = body?.action === 'accept' || body?.action === 'edit' ? 'accept' : body?.action === 'dismiss' ? 'dismiss' : null
  if (!Number.isInteger(suggestionId) || suggestionId < 1 || !action) {
    return NextResponse.json({ error: 'Choose accept, edit, or dismiss with a valid suggestion.' }, { status: 400 })
  }
  const edits = (body?.edits && typeof body.edits === 'object' ? body.edits : {}) as Partial<Payload>

  try {
    const [suggestion] = await db.select().from(agentSuggestions)
      .where(and(eq(agentSuggestions.id, suggestionId), eq(agentSuggestions.submissionId, id)))
      .limit(1)
    if (!suggestion) return NextResponse.json({ error: 'Suggestion not found for this ticket.' }, { status: 404 })
    if (suggestion.status !== 'pending') return NextResponse.json({ error: 'This suggestion has already been decided.' }, { status: 409 })

    const [ticket] = await db.select().from(submissions).where(eq(submissions.id, id)).limit(1)
    if (!ticket) return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 })

    const decidedAt = new Date()

    if (action === 'dismiss') {
      await db.update(agentSuggestions)
        .set({ status: 'dismissed', decidedBy: user.id, decidedAt })
        .where(eq(agentSuggestions.id, suggestionId))
      await audit({ actor: user, action: 'triage.dismiss', entity: 'submission', entityId: id, detail: { suggestionId }, request })
      return NextResponse.json({ ok: true, status: 'dismissed' })
    }

    const payload = { ...(suggestion.payload as Payload), ...edits }
    const updates: Partial<typeof submissions.$inferInsert> = {}

    let specialistName: string | null = null
    if (payload.specialistId) {
      const [person] = await db.select({ id: users.id, name: users.name, status: users.status })
        .from(users).where(eq(users.id, Number(payload.specialistId))).limit(1)
      if (!person || person.status !== 'active') {
        return NextResponse.json({ error: 'That specialist is not active. Pick another suggestion or specialist.' }, { status: 400 })
      }
      specialistName = person.name
      if (ticket.assignedTo !== person.id) {
        updates.assignedTo = person.id
        updates.assignedAt = decidedAt
        if (!ticket.dueAt) updates.dueAt = dueDateFrom(payload.urgency || ticket.urgency)
        await recordTicketEvent({ submissionId: id, actor: user, type: 'assigned', fromValue: ticket.assignedTo, toValue: person.name })
      }
    }

    const low = Math.max(0, Number(payload.priceLow) || 0)
    const high = Math.max(low, Number(payload.priceHigh) || low)
    const price = Math.round((low + high) / 2)
    if (price > 0) {
      updates.priceGhs = price.toFixed(2)
      if (payload.lane) updates.quoteLane = String(payload.lane).slice(0, 100)
      await recordTicketEvent({ submissionId: id, actor: user, type: 'quote', toValue: `GHS ${price}`, detail: `Triage suggestion accepted (range GHS ${low}–${high})` })
    }

    if (payload.integrityFlag && !ticket.integrityFlag) {
      updates.integrityFlag = true
      updates.integrityReason = String(payload.integrityReason || 'Flagged by triage agent').slice(0, 300)
    }

    const nextStatus = (() => {
      if (updates.assignedTo && /pending quote|quoted/i.test(ticket.status || '')) return 'Assigned'
      if (price > 0 && /pending quote/i.test(ticket.status || '')) return 'Quoted'
      return null
    })()
    if (nextStatus && nextStatus !== ticket.status) {
      updates.status = nextStatus
      await recordTicketEvent({ submissionId: id, actor: user, type: 'status', fromValue: ticket.status, toValue: nextStatus })
    }

    if (Object.keys(updates).length) {
      await db.update(submissions).set(updates).where(eq(submissions.id, id))
    }

    const finalPayload = { ...payload, specialistName: specialistName ?? payload.specialistName ?? null }
    const edited = JSON.stringify(edits) !== '{}'
    await db.update(agentSuggestions)
      .set({ status: edited ? 'edited' : 'accepted', payload: finalPayload, decidedBy: user.id, decidedAt })
      .where(eq(agentSuggestions.id, suggestionId))
    await audit({
      actor: user,
      action: edited ? 'triage.edit_accept' : 'triage.accept',
      entity: 'submission', entityId: id,
      detail: { suggestionId, specialistId: payload.specialistId ?? null, price },
      request,
    })
    return NextResponse.json({ ok: true, status: edited ? 'edited' : 'accepted', applied: { specialist: specialistName, price } })
  } catch (error) {
    logError('Triage decide failed:')
    return NextResponse.json({ error: 'Could not save that decision.' }, { status: 500 })
  }
}
