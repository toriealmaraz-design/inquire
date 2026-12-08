import { NextResponse } from 'next/server'
import { deadlineLabels } from '@/lib/deadline-label'
import { and, asc, desc, eq, inArray } from 'drizzle-orm'
import { db } from '@/lib/db'
import { deliverableFiles, payments, submissions, ticketEvents, ticketNotes, uploads, users } from '@/lib/db/schema'
import { missingQaChecks } from '@/components/admin/qa-checklist-keys'
import { guard } from '@/lib/authz-server'
import { can } from '@/lib/authz'
import { audit } from '@/lib/audit'
import { recordTicketEvent } from '@/lib/ticket-events'
import { dueDateFrom } from '@/lib/deadlines'
import { computeQuote, loadPricingConfig } from '@/lib/quote'
import { isTicketStatus } from '@/lib/ticket-status'
import { loadOperationsConfig } from '@/lib/operations'
import { detectSelfReferral } from '@/lib/self-referral'
import { notifyIfPref } from '@/lib/notify'
import { createHash } from 'node:crypto'

export const runtime = 'nodejs'

async function loadTicketFull(id: number) {
  const [row] = await db
    .select({
      id: submissions.id,
      ticketId: submissions.ticketId,
      category: submissions.category,
      serviceType: submissions.serviceType,
      title: submissions.title,
      scope: submissions.scope,
      urgency: submissions.urgency,
      clientContact: submissions.clientContact,
      briefDetails: submissions.briefDetails,
      fileUrls: submissions.fileUrls,
      status: submissions.status,
      assignedTo: submissions.assignedTo,
      assignedAt: submissions.assignedAt,
      dueAt: submissions.dueAt,
      priceGhs: submissions.priceGhs,
      specialistFeeGhs: submissions.specialistFeeGhs,
      commissionGhs: submissions.commissionGhs,
      referralCommissionGhs: submissions.referralCommissionGhs,
      paidAt: submissions.paidAt,
      paymentMethod: submissions.paymentMethod,
      quoteLane: submissions.quoteLane,
      quoteHours: submissions.quoteHours,
      quotePages: submissions.quotePages,
      quoteDeadline: submissions.quoteDeadline,
      quoteBreakdown: submissions.quoteBreakdown,
      quoteSentAt: submissions.quoteSentAt,
      createdAt: submissions.createdAt,
      handoffNote: submissions.handoffNote,
      integrityFlag: submissions.integrityFlag,
      integrityReason: submissions.integrityReason,
      integrityReviewedAt: submissions.integrityReviewedAt,
      integrityReviewedBy: submissions.integrityReviewedBy,
      consentAt: submissions.consentAt,
      referredBy: submissions.referredBy,
      selfReferralFlag: submissions.selfReferralFlag,
      selfReferralReason: submissions.selfReferralReason,
      consentVersion: submissions.consentVersion,
      refundStatus: submissions.refundStatus,
      refundAmountGhs: submissions.refundAmountGhs,
      refundReason: submissions.refundReason,
      refundedAt: submissions.refundedAt,
      source: submissions.source,
      campaign: submissions.campaign,
      revisionCount: submissions.revisionCount,
      qaChecklist: submissions.qaChecklist,
      qaSignedOffAt: submissions.qaSignedOffAt,
      submittedAt: submissions.submittedAt,
      submittedBy: submissions.submittedBy,
      reviewedBy: submissions.reviewedBy,
      reviewedAt: submissions.reviewedAt,
      reviewNote: submissions.reviewNote,
      reviewRound: submissions.reviewRound,
    })
    .from(submissions)
    .where(eq(submissions.id, id))
    .limit(1)
  return row ?? null
}

export type LoadedTicket = Awaited<ReturnType<typeof loadTicketFull>>

async function loadTicket(id: number): Promise<{ ticket: LoadedTicket | null; degraded?: string }> {
  try {
    return { ticket: await loadTicketFull(id) }
  } catch (error) {
    const code = (error as { code?: string; cause?: { code?: string; message?: string } })?.cause?.code
      || (error as { code?: string })?.code
    const msg = String((error as { cause?: { message?: string } })?.cause?.message || (error as Error)?.message || '')
    if (code !== '42703' && !/does not exist/.test(msg)) throw error
    const missing = msg.match(/column (?:[\w.]+\.)?(\w+) does not exist/)?.[1] || 'unknown column'
    console.error(`Ticket detail degraded (missing column ${missing}):`, error)
    const [row] = await db.select({
      id: submissions.id,
      ticketId: submissions.ticketId,
      category: submissions.category,
      serviceType: submissions.serviceType,
      title: submissions.title,
      scope: submissions.scope,
      urgency: submissions.urgency,
      clientContact: submissions.clientContact,
      briefDetails: submissions.briefDetails,
      fileUrls: submissions.fileUrls,
      status: submissions.status,
      assignedTo: submissions.assignedTo,
      priceGhs: submissions.priceGhs,
      paidAt: submissions.paidAt,
      createdAt: submissions.createdAt,
      revisionCount: submissions.revisionCount,
    }).from(submissions).where(eq(submissions.id, id)).limit(1)
    if (!row) return { ticket: null }
    return {
      degraded: missing,
      ticket: {
        ...row,
        assignedAt: null, dueAt: null, specialistFeeGhs: null, commissionGhs: null,
        referralCommissionGhs: null, paymentMethod: null, quoteLane: null, quoteHours: null,
        quotePages: null, quoteDeadline: null, quoteBreakdown: null, quoteSentAt: null,
        handoffNote: null, integrityFlag: false, integrityReason: null,
        integrityReviewedAt: null, integrityReviewedBy: null, consentAt: null, consentVersion: null,
        referredBy: null, selfReferralFlag: false, selfReferralReason: null,
        refundStatus: 'none', refundAmountGhs: null, refundReason: null, refundedAt: null,
        source: null, campaign: null,
        qaChecklist: null, qaSignedOffAt: null, submittedAt: null, submittedBy: null,
        reviewedBy: null, reviewedAt: null, reviewNote: null, reviewRound: 1,
      } as LoadedTicket,
    }
  }
}

export async function GET(_request: Request, context: { params: Promise<{ id: string }> }) {
  const allowed = await guard('view_all_tickets')
  if (!allowed.ok) return allowed.response
  const { user, principal } = allowed
  const id = Number((await context.params).id)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid ticket.' }, { status: 400 })

  try {
    const { ticket, degraded } = await loadTicket(id)
    if (!ticket) return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 })
    if (principal === 'specialist' && ticket.assignedTo !== user.id) {
      return NextResponse.json({ error: 'This ticket is not assigned to you.' }, { status: 403 })
    }

    const [notes, events, paymentRows, files, assignable] = await Promise.all([
      principal === 'specialist'
        ? Promise.resolve([])
        : db
            .select({ id: ticketNotes.id, body: ticketNotes.body, createdAt: ticketNotes.createdAt, authorName: users.name })
            .from(ticketNotes)
            .leftJoin(users, eq(ticketNotes.authorId, users.id))
            .where(eq(ticketNotes.submissionId, id))
            .orderBy(desc(ticketNotes.createdAt)),
      db
        .select({ id: ticketEvents.id, type: ticketEvents.type, fromValue: ticketEvents.fromValue, toValue: ticketEvents.toValue, detail: ticketEvents.detail, actorName: ticketEvents.actorName, createdAt: ticketEvents.createdAt })
        .from(ticketEvents)
        .where(eq(ticketEvents.submissionId, id))
        .orderBy(asc(ticketEvents.createdAt)),
      principal === 'specialist'
        ? Promise.resolve([])
        : db
            .select({ id: payments.id, amountGhs: payments.amountGhs, method: payments.method, status: payments.status, reference: payments.reference, note: payments.note, paidAt: payments.paidAt, createdAt: payments.createdAt })
            .from(payments)
            .where(eq(payments.submissionId, id))
            .orderBy(desc(payments.createdAt)),
      db
        .select({ id: uploads.id, fileName: uploads.fileName, fileUrl: uploads.fileUrl, fileType: uploads.fileType, fileSize: uploads.fileSize, createdAt: uploads.createdAt })
        .from(uploads)
        .where(eq(uploads.submissionId, id))
        .orderBy(desc(uploads.createdAt)),
      can(user.role, 'assign_tickets')
        ? db
            .select({ id: users.id, name: users.name, email: users.email, role: users.role })
            .from(users)
            .where(and(eq(users.status, 'active'), inArray(users.role, ['field_specialist', 'admin', 'academic_lead', 'it_graphics_lead', 'super_admin'])))
            .orderBy(users.name)
        : Promise.resolve([]),
    ])

    const operations = await loadOperationsConfig()
    const contactKey = ticket.clientContact?.trim() ? ticket.clientContact.trim() : `unknown-${ticket.id}`
    const clientCode = `CL-${createHash('md5').update(contactKey).digest('hex').slice(0, 8).toUpperCase()}`
    return NextResponse.json({ ticket: { ...ticket, ...deadlineLabels(ticket.dueAt) }, notes, events, payments: paymentRows, files, assignable, clientCode, revisionRoundsIncluded: operations.revisionRoundsIncluded, ...(degraded ? { degraded } : {}) })
  } catch (error) {
    console.error('Ticket detail failed:', error)
    return NextResponse.json({ error: 'Could not load this ticket.' }, { status: 500 })
  }
}

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const allowed = await guard('update_assigned_ticket')
  if (!allowed.ok) return allowed.response
  const { user, principal } = allowed
  const id = Number((await context.params).id)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid ticket.' }, { status: 400 })

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return NextResponse.json({ error: 'Invalid request.' }, { status: 400 })

  try {
    const { ticket } = await loadTicket(id)
    if (!ticket) return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 })
    if (principal === 'specialist' && ticket.assignedTo !== user.id) {
      return NextResponse.json({ error: 'This ticket is not assigned to you.' }, { status: 403 })
    }

    const updates: Partial<typeof submissions.$inferInsert> = {}
    const changes: string[] = []

    if (body.status !== undefined) {
      if (!isTicketStatus(body.status)) return NextResponse.json({ error: 'Choose a valid status.' }, { status: 400 })
      if (principal === 'specialist' && /paid|cancel/i.test(body.status)) {
        return NextResponse.json({ error: 'Only an admin can mark a ticket paid or cancelled.' }, { status: 403 })
      }
      if (body.status === 'In review' && ticket.status !== 'In review') {
        return NextResponse.json({ error: 'Use “Submit for review” in the Deliverables panel — it checks the QA gate and attached files.' }, { status: 400 })
      }
      if (body.status === 'Approved' && ticket.status !== 'Approved') {
        return NextResponse.json({ error: 'Use Approve in the Deliverables panel so the review rules and audit trail apply.' }, { status: 400 })
      }
      // Delivery gate (same rule as the legacy submissions route): QA complete
      // + signed off, and approved deliverables where the review flow is used.
      if (body.status === 'Delivered' && ticket.status !== 'Delivered') {
        const missingQa = ticket.qaChecklist ? missingQaChecks(ticket.qaChecklist) : []
        if (!ticket.qaSignedOffAt && ticket.qaChecklist) missingQa.push('Quality assurance sign-off')
        if (missingQa.length) {
          return NextResponse.json({ error: `Complete the quality-assurance checklist before delivery: ${missingQa.join(', ')}.` }, { status: 400 })
        }
        const [dvCount] = await db.select({ id: deliverableFiles.id }).from(deliverableFiles)
          .where(and(eq(deliverableFiles.submissionId, id), inArray(deliverableFiles.status, ['draft', 'submitted', 'approved']))).limit(1)
        if (dvCount && ticket.status !== 'Approved') {
          return NextResponse.json({ error: 'Approve the submitted deliverables before marking this ticket delivered.' }, { status: 400 })
        }
      }
      if (body.status !== ticket.status) {
        updates.status = body.status
        changes.push('status')
        await recordTicketEvent({ submissionId: id, actor: user, type: 'status', fromValue: ticket.status, toValue: body.status })
      }
    }

    if (principal === 'specialist') {
      // Specialists may only move their own assigned ticket through delivery states.
      if (Object.keys(body).some((key) => !['status', 'handoffNote'].includes(key))) {
        return NextResponse.json({ error: 'Specialists can only update the status of assigned tickets.' }, { status: 403 })
      }
    }

    if (can(user.role, 'assign_tickets') && body.assignedTo !== undefined) {
      const targetId = body.assignedTo === null || body.assignedTo === '' ? null : Number(body.assignedTo)
      if (targetId !== null && (!Number.isInteger(targetId) || targetId < 1)) {
        return NextResponse.json({ error: 'Choose a valid specialist.' }, { status: 400 })
      }
      if (targetId !== ticket.assignedTo) {
        if (targetId) {
          const [target] = await db.select({ id: users.id, name: users.name }).from(users).where(and(eq(users.id, targetId), eq(users.status, 'active'))).limit(1)
          if (!target) return NextResponse.json({ error: 'Specialist not found or inactive.' }, { status: 404 })
          updates.assignedTo = targetId
          const selfRefReason = await detectSelfReferral({ referredBy: ticket.referredBy, assignedTo: targetId, clientContact: ticket.clientContact })
          if (selfRefReason) {
            updates.selfReferralFlag = true
            updates.selfReferralReason = selfRefReason
            await recordTicketEvent({ submissionId: id, actor: user, type: 'self_referral', detail: selfRefReason })
          }
          updates.assignedAt = new Date()
          updates.dueAt = ticket.dueAt ?? dueDateFrom(ticket.urgency)
          if (!ticket.status || /pending quote|quoted/i.test(ticket.status)) updates.status = 'Assigned'
          await recordTicketEvent({ submissionId: id, actor: user, type: 'assigned', fromValue: ticket.assignedTo, toValue: target.name })
        } else {
          updates.assignedTo = null
          updates.assignedAt = null
          await recordTicketEvent({ submissionId: id, actor: user, type: 'unassigned', fromValue: ticket.assignedTo, toValue: null })
        }
        changes.push('assignment')
      }
    }

    if (body.dueAt !== undefined && can(user.role, 'manage_tickets')) {
      const due = body.dueAt ? new Date(body.dueAt) : null
      if (due && Number.isNaN(due.getTime())) return NextResponse.json({ error: 'Invalid due date.' }, { status: 400 })
      updates.dueAt = due
      changes.push('deadline')
      await recordTicketEvent({ submissionId: id, actor: user, type: 'deadline', toValue: due?.toISOString() ?? null })
    }

    if (body.quote !== undefined && can(user.role, 'manage_tickets')) {
      const quote = body.quote || {}
      const config = await loadPricingConfig()
      const result = computeQuote(config, {
        lane: String(quote.lane || ticket.serviceType),
        hours: quote.hours ?? null,
        pages: quote.pages ?? null,
        deadline: quote.deadline ?? ticket.urgency,
        academicLevel: quote.academicLevel,
        citationAudit: quote.citationAudit,
      })
      updates.priceGhs = result.total.toFixed(2)
      updates.quoteLane = result.lane
      updates.quoteHours = result.unit === 'hours' ? result.volume.toFixed(2) : null
      updates.quotePages = result.unit !== 'hours' ? result.volume.toFixed(2) : null
      updates.quoteDeadline = result.deadline
      updates.quoteBreakdown = { ...result.breakdown, low: result.low, high: result.high, total: result.total, computedAt: new Date().toISOString() }
      updates.status = ticket.status && /pending quote/i.test(ticket.status) ? 'Quoted' : (updates.status ?? ticket.status)
      changes.push('quote')
      await recordTicketEvent({ submissionId: id, actor: user, type: 'quote', toValue: `GHS ${result.total}`, detail: `${result.lane}, ${result.volume} ${result.unit}, ${result.deadline}` })
      if (body.markSent) {
        updates.quoteSentAt = new Date()
        await recordTicketEvent({ submissionId: id, actor: user, type: 'quote_sent', detail: `GHS ${result.total} sent to client` })
        changes.push('quote_sent')
      }
    }

    if (body.specialistFeeGhs !== undefined && can(user.role, 'manage_tickets')) {
      const fee = Number(body.specialistFeeGhs)
      if (!Number.isFinite(fee) || fee < 0 || fee > 1_000_000) {
        return NextResponse.json({ error: 'Specialist payout must be GHS 0 or more.' }, { status: 400 })
      }
      const rounded = fee.toFixed(2)
      if (ticket.specialistFeeGhs !== rounded) {
        updates.specialistFeeGhs = rounded
        changes.push('specialist_fee')
        await recordTicketEvent({ submissionId: id, actor: user, type: 'specialist_fee', toValue: `GHS ${rounded}` })
      }
    }

    if (body.refund !== undefined && can(user.role, 'record_payments')) {
      const refund = (body.refund && typeof body.refund === 'object' ? body.refund : {}) as Record<string, unknown>
      const refundStatus = refund.status === 'refunded' || refund.status === 'disputed' ? refund.status : refund.status === 'none' ? 'none' : null
      if (!refundStatus) return NextResponse.json({ error: 'Choose refunded, disputed, or none.' }, { status: 400 })
      if (refundStatus === 'none') {
        updates.refundStatus = 'none'
        updates.refundAmountGhs = null
        updates.refundReason = null
        updates.refundedAt = null
        updates.refundedBy = null
        changes.push('refund_cleared')
        await recordTicketEvent({ submissionId: id, actor: user, type: 'refund', detail: 'Refund/dispute cleared by admin' })
      } else {
        const amount = Number(refund.amountGhs)
        const reason = typeof refund.reason === 'string' ? refund.reason.trim().slice(0, 500) : ''
        if (!Number.isFinite(amount) || amount <= 0) return NextResponse.json({ error: 'Enter the refund amount in GHS.' }, { status: 400 })
        if (ticket.priceGhs && amount > Number(ticket.priceGhs)) return NextResponse.json({ error: 'The refund cannot be more than the ticket price.' }, { status: 400 })
        if (!reason) return NextResponse.json({ error: 'Give a reason for the refund or dispute.' }, { status: 400 })
        updates.refundStatus = refundStatus
        updates.refundAmountGhs = amount.toFixed(2)
        updates.refundReason = reason
        updates.refundedAt = new Date()
        updates.refundedBy = user.id
        changes.push(`refund_${refundStatus}`)
        await recordTicketEvent({ submissionId: id, actor: user, type: 'refund', detail: `${refundStatus}: GHS ${amount.toFixed(2)} — ${reason}` })
      }
    }

    if (body.selfReferralClear === true && can(user.role, 'manage_tickets')) {
      updates.selfReferralFlag = false
      updates.selfReferralReason = null
      changes.push('self_referral_cleared')
      await recordTicketEvent({ submissionId: id, actor: user, type: 'self_referral_cleared', detail: 'Self-referral flag cleared by admin' })
    }

    if (body.integrityDecision !== undefined && can(user.role, 'manage_tickets')) {
      const decision = body.integrityDecision === 'clear' ? 'clear' : body.integrityDecision === 'confirm' ? 'confirm' : null
      if (!decision) return NextResponse.json({ error: 'Choose clear or confirm for the integrity review.' }, { status: 400 })
      if (decision === 'clear') updates.integrityFlag = false
      updates.integrityReviewedAt = new Date()
      updates.integrityReviewedBy = user.id
      changes.push(decision === 'clear' ? 'integrity_cleared' : 'integrity_confirmed')
      await recordTicketEvent({
        submissionId: id, actor: user, type: 'integrity_review',
        detail: decision === 'clear' ? 'Integrity flag cleared by admin' : 'Integrity flag confirmed by admin',
      })
    }

    if (body.handoffNote !== undefined) {
      updates.handoffNote = typeof body.handoffNote === 'string' ? body.handoffNote.trim().slice(0, 4000) : null
      changes.push('handoff')
      await recordTicketEvent({ submissionId: id, actor: user, type: 'handoff', detail: 'Handoff note updated' })
    }

    if (!changes.length) return NextResponse.json({ error: 'Nothing to update.' }, { status: 400 })

    await db.update(submissions).set(updates).where(eq(submissions.id, id))
    if (updates.assignedTo) {
      await notifyIfPref(updates.assignedTo, 'ticketAssigned', {
        title: `New assignment: ${ticket.ticketId}`,
        body: `${ticket.serviceType} · ${ticket.category}`,
        url: '/agent/dashboard',
        tag: 'assignment',
      })
    }
    const updated = (await loadTicket(id)).ticket
    await audit({ actor: user, action: 'ticket.update', entity: 'submission', entityId: id, detail: { changes }, request })
    return NextResponse.json({ ok: true, ticket: updated })
  } catch (error) {
    console.error('Ticket update failed:', error)
    return NextResponse.json({ error: 'Could not update this ticket.' }, { status: 500 })
  }
}
