import { NextResponse } from 'next/server'
import { lookup } from 'node:dns/promises'
import { isIP } from 'node:net'
import { and, eq, inArray, lt, sql } from 'drizzle-orm'
import { db } from '@/lib/db'
import { deliverableFiles, submissions, users } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { notifyUsers } from '@/lib/notify'
import { recordTicketEvent } from '@/lib/ticket-events'
import { ADMIN_ROLES } from '@/lib/auth'
import { missingQaChecks } from '@/components/admin/qa-checklist-keys'
import { canReviewTicket, loadTicketReviewFields, stripContactInfo } from '@/lib/deliverables'
import { loadOperationsConfig } from '@/lib/operations'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const DAY_MS = 86_400_000

function isPrivateIp(ip: string): boolean {
  if (isIP(ip) === 6) {
    const lower = ip.toLowerCase()
    return lower === '::1' || lower.startsWith('fc') || lower.startsWith('fd') || lower.startsWith('fe80')
  }
  const parts = ip.split('.').map(Number)
  if (parts.length !== 4 || parts.some((n) => Number.isNaN(n))) return true
  const [a, b] = parts
  return a === 10 || a === 127 || a === 0 || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 169 && b === 254)
}

/** SSRF-safe reachability check for external deliverable links (https only, public addresses only). */
async function assertLinkOpens(rawUrl: string): Promise<boolean> {
  let url: URL
  try {
    url = new URL(rawUrl)
  } catch {
    return false
  }
  for (let attempt = 0; attempt < 4; attempt++) {
    if (url.protocol !== 'https:') return false
    const host = url.hostname.toLowerCase()
    if (!host || host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return false
    const literal = isIP(host)
    if (literal) {
      if (isPrivateIp(host)) return false
    } else {
      const records = await lookup(host, { all: true }).catch(() => [])
      if (!records.length || records.some((r) => isPrivateIp(r.address))) return false
    }
    const res = await fetch(url, {
      method: 'GET',
      headers: { Range: 'bytes=0-0', 'User-Agent': 'GeminiNexus-LinkCheck/1.0' },
      redirect: 'manual',
      signal: AbortSignal.timeout(8_000),
    }).catch(() => null)
    if (!res) return false
    if (res.status >= 300 && res.status < 400) {
      const loc = res.headers.get('location')
      if (!loc) return false
      url = new URL(loc, url)
      continue
    }
    return res.status < 400
  }
  return false
}

async function notifyAdmins(title: string, body: string, ticketId: string) {
  const admins = await db.select({ id: users.id }).from(users)
    .where(and(eq(users.status, 'active'), inArray(users.role, [...ADMIN_ROLES])))
  await notifyUsers(admins.map((a) => a.id), { title, body, url: '/dashboard?tab=Tickets', tag: `review-${ticketId}` }).catch(() => {})
}

/**
 * Specialist submit-for-review and admin review decisions.
 *  - submit: assigned specialist only; QA checklist signed off; ≥1 file this round.
 *  - approve / request_changes: Admin/Owner/Lane lead for the lane; never the submitter.
 *  - confirm_link: reviewer verifies an external link actually opens (SSRF-safe).
 * Every transition is audit-logged and recorded on the ticket timeline.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const id = Number((await context.params).id)
  if (!Number.isInteger(id) || id < 1) return NextResponse.json({ error: 'Invalid ticket.' }, { status: 400 })
  const body = await request.json().catch(() => null)
  const action = body?.action

  if (action === 'submit') {
    const allowed = await guard('update_assigned_ticket')
    if (!allowed.ok) return allowed.response
    const { user, principal } = allowed
    const [ticket] = await db.select({
      status: submissions.status, assignedTo: submissions.assignedTo, reviewRound: submissions.reviewRound,
      qaChecklist: submissions.qaChecklist, qaSignedOffAt: submissions.qaSignedOffAt, ticketId: submissions.ticketId,
    }).from(submissions).where(eq(submissions.id, id)).limit(1)
    if (!ticket) return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 })
    if (principal !== 'specialist' || ticket.assignedTo !== user.id) {
      return NextResponse.json({ error: 'Only the assigned specialist can submit work for review.' }, { status: 403 })
    }
    if (!['Assigned', 'In Progress', 'Revision', 'Changes Requested'].includes(ticket.status || '')) {
      return NextResponse.json({ error: `Work cannot be submitted while the ticket is “${ticket.status || 'Pending Quote'}”.` }, { status: 409 })
    }
    const missingQa = missingQaChecks(ticket.qaChecklist)
    if (missingQa.length || !ticket.qaSignedOffAt) {
      const bits = [...missingQa]
      if (!ticket.qaSignedOffAt && !bits.length) bits.push('quality-assurance sign-off')
      return NextResponse.json({ error: `Complete the QA checklist and sign it off before submitting: ${bits.join(', ')}.` }, { status: 400 })
    }
    const roundFiles = await db.select({ id: deliverableFiles.id }).from(deliverableFiles)
      .where(and(
        eq(deliverableFiles.submissionId, id),
        eq(deliverableFiles.versionRound, ticket.reviewRound),
        eq(deliverableFiles.status, 'draft'),
      )).limit(1)
    if (!roundFiles.length) {
      return NextResponse.json({ error: 'Add at least one deliverable file (or external link) before submitting.' }, { status: 400 })
    }

    const updates: Partial<typeof submissions.$inferInsert> = {
      status: 'In review',
      submittedAt: new Date(),
      submittedBy: user.id,
      reviewedBy: null,
      reviewedAt: null,
      reviewNote: null,
    }
    if (typeof body?.handoffNote === 'string') {
      const cleaned = stripContactInfo(body.handoffNote.trim().slice(0, 2000))
      updates.handoffNote = cleaned.text || null
      if (cleaned.text) updates.handoffAt = new Date()
    }
    await db.update(submissions).set(updates).where(eq(submissions.id, id))
    await db.update(deliverableFiles)
      .set({ status: 'submitted', updatedAt: new Date() })
      .where(and(eq(deliverableFiles.submissionId, id), eq(deliverableFiles.versionRound, ticket.reviewRound), eq(deliverableFiles.status, 'draft')))
    await recordTicketEvent({ submissionId: id, actor: user, type: 'submitted_review', detail: `Round ${ticket.reviewRound}` })
    await audit({ actor: user, action: 'ticket.submit_review', entity: 'submission', entityId: id, detail: { round: ticket.reviewRound }, request })
    await notifyAdmins('Submission waiting for review', `${ticket.ticketId} was submitted for review.`, ticket.ticketId)
    return NextResponse.json({ ok: true, status: 'In review' })
  }

  if (action === 'confirm_link') {
    const allowed = await guard('manage_tickets')
    if (!allowed.ok) return allowed.response
    const { user } = allowed
    const ticket = await loadTicketReviewFields(id)
    if (!ticket) return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 })
    if (!canReviewTicket(user, ticket)) return NextResponse.json({ error: 'Only an Admin, Owner or the Lane lead for this lane can review this ticket.' }, { status: 403 })
    const fileId = Number(body?.fileId)
    const [file] = Number.isInteger(fileId) && fileId > 0
      ? await db.select().from(deliverableFiles).where(eq(deliverableFiles.id, fileId)).limit(1)
      : []
    if (!file || file.submissionId !== id || file.kind !== 'external_link' || !file.externalUrl) {
      return NextResponse.json({ error: 'External link not found.' }, { status: 404 })
    }
    if (ticket.submittedBy === user.id || file.uploadedBy === user.id) {
      return NextResponse.json({ error: 'You cannot verify your own submission.' }, { status: 403 })
    }
    const opens = await assertLinkOpens(file.externalUrl).catch(() => false)
    if (!opens) return NextResponse.json({ error: 'That link did not open. Ask the specialist to check it.' }, { status: 400 })
    await db.update(deliverableFiles)
      .set({ linkVerifiedAt: new Date(), linkVerifiedBy: user.id, updatedAt: new Date() })
      .where(eq(deliverableFiles.id, file.id))
    await audit({ actor: user, action: 'deliverable.link_verified', entity: 'submission', entityId: id, detail: { fileId: file.id }, request })
    return NextResponse.json({ ok: true, verified: true })
  }

  if (action === 'approve' || action === 'request_changes') {
    const allowed = await guard('manage_tickets')
    if (!allowed.ok) return allowed.response
    const { user } = allowed
    const [ticket] = await db.select({
      status: submissions.status, category: submissions.category, assignedTo: submissions.assignedTo,
      submittedBy: submissions.submittedBy, reviewRound: submissions.reviewRound, ticketId: submissions.ticketId,
    }).from(submissions).where(eq(submissions.id, id)).limit(1)
    if (!ticket) return NextResponse.json({ error: 'Ticket not found.' }, { status: 404 })
    if (!canReviewTicket(user, ticket)) {
      return NextResponse.json({ error: 'Only an Admin, Owner or the Lane lead for this lane can review this ticket.' }, { status: 403 })
    }
    if (ticket.status !== 'In review') {
      return NextResponse.json({ error: 'This ticket is not waiting for review.' }, { status: 409 })
    }
    if (ticket.submittedBy === user.id) {
      return NextResponse.json({ error: 'You cannot approve your own submission.' }, { status: 403 })
    }
    const now = new Date()

    if (action === 'request_changes') {
      const note = typeof body?.note === 'string' ? body.note.trim().slice(0, 2000) : ''
      if (note.length < 3) return NextResponse.json({ error: 'Write what needs to change (note required).' }, { status: 400 })
      const cleaned = stripContactInfo(note)
      await db.update(submissions).set({
        status: 'Changes Requested',
        reviewNote: cleaned.text,
        reviewedBy: user.id,
        reviewedAt: now,
        reviewRound: sql`${submissions.reviewRound} + 1`,
      }).where(eq(submissions.id, id))
      await db.update(deliverableFiles)
        .set({ status: 'draft', updatedAt: now })
        .where(and(eq(deliverableFiles.submissionId, id), eq(deliverableFiles.versionRound, ticket.reviewRound), eq(deliverableFiles.status, 'submitted')))
      await recordTicketEvent({ submissionId: id, actor: user, type: 'review_changes_requested', detail: cleaned.text })
      await audit({ actor: user, action: 'ticket.review_changes', entity: 'submission', entityId: id, detail: { note: cleaned.text, round: ticket.reviewRound }, request })
      if (ticket.assignedTo) {
        await notifyUsers([ticket.assignedTo], { title: 'Changes requested', body: `${ticket.ticketId}: ${cleaned.text.slice(0, 140)}`, url: '/agent/dashboard', tag: `review-${ticket.ticketId}` }).catch(() => {})
      }
      return NextResponse.json({ ok: true, status: 'Changes Requested' })
    }

    // approve — external links in this round must have been verified first
    const unverified = await db.select({ id: deliverableFiles.id }).from(deliverableFiles)
      .where(and(
        eq(deliverableFiles.submissionId, id),
        eq(deliverableFiles.versionRound, ticket.reviewRound),
        eq(deliverableFiles.kind, 'external_link'),
        inArray(deliverableFiles.status, ['submitted', 'draft']),
        sql`${deliverableFiles.linkVerifiedAt} is null`,
      )).limit(1)
    if (unverified.length) {
      return NextResponse.json({ error: 'Confirm that each external link opens before approving.' }, { status: 400 })
    }
    const ops = await loadOperationsConfig()
    const deleteAfter = new Date(now.getTime() + ops.deliverableRetentionAfterApprovalDays * DAY_MS)
    await db.update(submissions).set({
      status: 'Approved',
      reviewedBy: user.id,
      reviewedAt: now,
      reviewNote: null,
    }).where(eq(submissions.id, id))
    await db.update(deliverableFiles)
      .set({ status: 'approved', deleteAfter, updatedAt: now })
      .where(and(eq(deliverableFiles.submissionId, id), eq(deliverableFiles.versionRound, ticket.reviewRound), inArray(deliverableFiles.status, ['submitted', 'draft'])))
    // Older rounds are superseded and expire immediately (space saving).
    await db.update(deliverableFiles)
      .set({ status: 'superseded', deleteAfter: now, updatedAt: now })
      .where(and(
        eq(deliverableFiles.submissionId, id),
        lt(deliverableFiles.versionRound, ticket.reviewRound),
        inArray(deliverableFiles.status, ['submitted', 'approved']),
      ))
    await recordTicketEvent({ submissionId: id, actor: user, type: 'review_approved', detail: `Round ${ticket.reviewRound}` })
    await audit({ actor: user, action: 'ticket.review_approve', entity: 'submission', entityId: id, detail: { round: ticket.reviewRound }, request })
    if (ticket.assignedTo) {
      await notifyUsers([ticket.assignedTo], { title: 'Work approved', body: `${ticket.ticketId} was approved and is ready to deliver.`, url: '/agent/dashboard', tag: `review-${ticket.ticketId}` }).catch(() => {})
    }
    return NextResponse.json({ ok: true, status: 'Approved' })
  }

  return NextResponse.json({ error: 'Choose an action: submit, approve, request_changes or confirm_link.' }, { status: 400 })
}
