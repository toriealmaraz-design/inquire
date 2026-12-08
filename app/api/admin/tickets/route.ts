import { NextResponse } from 'next/server'
import { deadlineLabels } from '@/lib/deadline-label'
import { and, desc, eq, gte, ilike, inArray, lte, or, sql, type SQL } from 'drizzle-orm'
import { alias } from 'drizzle-orm/pg-core'
import { db } from '@/lib/db'
import { submissions, ticketEvents, users } from '@/lib/db/schema'
import { guard } from '@/lib/authz-server'
import { can } from '@/lib/authz'
import { audit } from '@/lib/audit'
import { dueDateFrom } from '@/lib/deadlines'
import { isTicketStatus } from '@/lib/ticket-status'
import { detectSelfReferral } from '@/lib/self-referral'
import { hasGranular, loadEffectivePermissions, rolesEngineEnabled, ticketScopeCondition } from '@/lib/authz-db'
import { notifyIfPref } from '@/lib/notify'

export const runtime = 'nodejs'

const assignee = alias(users, 'assignee')

export async function GET(request: Request) {
  const allowed = await guard('view_all_tickets')
  if (!allowed.ok) return allowed.response
  const { user, principal } = allowed

  const params = new URL(request.url).searchParams
  const q = (params.get('q') || '').trim().slice(0, 120)
  const status = (params.get('status') || '').trim().slice(0, 40)
  const lane = (params.get('lane') || '').trim().slice(0, 60)
  const specialist = Number(params.get('specialist') || 0)
  const deadlineFrom = params.get('deadlineFrom')
  const deadlineTo = params.get('deadlineTo')
  const limit = Math.min(200, Math.max(1, Number(params.get('limit') || 100)))
  const offset = Math.max(0, Number(params.get('offset') || 0))

  const conditions: SQL[] = []
  let scopeCondition: SQL | undefined
  let effectivePerms: Awaited<ReturnType<typeof loadEffectivePermissions>> = null
  if (await rolesEngineEnabled()) {
    effectivePerms = await loadEffectivePermissions(user.id, user.role)
    if (effectivePerms) scopeCondition = ticketScopeCondition(effectivePerms, user)
    else if (principal === 'specialist') scopeCondition = eq(submissions.assignedTo, user.id)
  } else if (principal === 'specialist') scopeCondition = eq(submissions.assignedTo, user.id)
  if (scopeCondition) conditions.push(scopeCondition)
  if (q) {
    const needle = `%${q}%`
    conditions.push(or(
      ilike(submissions.ticketId, needle),
      ilike(submissions.title, needle),
      ilike(submissions.serviceType, needle),
      ilike(submissions.clientContact, needle),
      ilike(submissions.briefDetails, needle),
    ) as SQL)
  }
  if (status) conditions.push(eq(submissions.status, status))
  if (lane) conditions.push(eq(submissions.category, lane))
  if (Number.isInteger(specialist) && specialist > 0) conditions.push(eq(submissions.assignedTo, specialist))
  if (deadlineFrom) conditions.push(gte(submissions.dueAt, new Date(deadlineFrom)))
  if (deadlineTo) conditions.push(lte(submissions.dueAt, new Date(`${deadlineTo}T23:59:59.999Z`)))

  const where = conditions.length ? and(...conditions) : undefined

  const assignableAllowed = effectivePerms ? hasGranular(effectivePerms, 'tickets.assign') : can(user.role, 'assign_tickets')
  const assignableQuery = assignableAllowed
    ? db
        .select({ id: users.id, name: users.name, email: users.email, role: users.role })
        .from(users)
        .where(and(eq(users.status, 'active'), inArray(users.role, ['field_specialist', 'admin', 'academic_lead', 'it_graphics_lead', 'super_admin'])))
        .orderBy(users.name)
    : Promise.resolve([])

  try {
    const [rows, countResult, assignable] = await Promise.all([
      db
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
          assigneeName: assignee.name,
          priceGhs: submissions.priceGhs,
          paidAt: submissions.paidAt,
          dueAt: submissions.dueAt,
      submittedAt: submissions.submittedAt,
      submittedBy: submissions.submittedBy,
      reviewRound: submissions.reviewRound,
          createdAt: submissions.createdAt,
          quoteLane: submissions.quoteLane,
          quoteHours: submissions.quoteHours,
          quotePages: submissions.quotePages,
          quoteDeadline: submissions.quoteDeadline,
          quoteBreakdown: submissions.quoteBreakdown,
          quoteSentAt: submissions.quoteSentAt,
          paymentMethod: submissions.paymentMethod,
          specialistFeeGhs: submissions.specialistFeeGhs,
          revisionCount: submissions.revisionCount,
          integrityFlag: submissions.integrityFlag,
          integrityReason: submissions.integrityReason,
          refundStatus: submissions.refundStatus,
          refundAmountGhs: submissions.refundAmountGhs,
          source: submissions.source,
          campaign: submissions.campaign,
        })
        .from(submissions)
        .leftJoin(assignee, eq(submissions.assignedTo, assignee.id))
        .where(where)
        .orderBy(sql`${submissions.dueAt} asc nulls last`, desc(submissions.createdAt))
        .limit(limit)
        .offset(offset),
      db.select({ count: sql<number>`count(*)::int` }).from(submissions).where(where),
      assignableQuery,
    ])

    return NextResponse.json({ rows: rows.map((r) => ({ ...r, ...deadlineLabels(r.dueAt) })), total: Number(countResult[0]?.count ?? 0), assignable })
  } catch (error) {
    const errCode = (error as { code?: string; cause?: { code?: string; message?: string } })?.cause?.code
      || (error as { code?: string })?.code
    const errMsg = String((error as { cause?: { message?: string } })?.cause?.message || (error as Error)?.message || '')
    if (errCode !== '42703' && !/does not exist/.test(errMsg)) {
      console.error('Ticket list failed:', error)
      return NextResponse.json({ error: 'Could not load tickets.' }, { status: 500 })
    }
    const missing = errMsg.match(/column (?:[\w.]+\.)?(\w+) does not exist/)?.[1] || 'unknown column'
    console.error(`Tickets degraded mode (missing column ${missing}):`, error)
    try {
      const coreConditions: SQL[] = []
      if (scopeCondition) coreConditions.push(scopeCondition)
      if (q) {
        const needle = `%${q}%`
        coreConditions.push(or(
          ilike(submissions.ticketId, needle),
          ilike(submissions.title, needle),
          ilike(submissions.serviceType, needle),
        ) as SQL)
      }
      if (status) coreConditions.push(eq(submissions.status, status))
      if (lane) coreConditions.push(eq(submissions.category, lane))
      if (Number.isInteger(specialist) && specialist > 0) coreConditions.push(eq(submissions.assignedTo, specialist))
      const coreWhere = coreConditions.length ? and(...coreConditions) : undefined
      const [coreRows, coreCount, assignable] = await Promise.all([
        db.select({
          id: submissions.id,
          ticketId: submissions.ticketId,
          category: submissions.category,
          serviceType: submissions.serviceType,
          title: submissions.title,
          scope: submissions.scope,
          urgency: submissions.urgency,
          status: submissions.status,
          assignedTo: submissions.assignedTo,
          assigneeName: assignee.name,
          priceGhs: submissions.priceGhs,
          paidAt: submissions.paidAt,
          createdAt: submissions.createdAt,
        }).from(submissions)
          .leftJoin(assignee, eq(submissions.assignedTo, assignee.id))
          .where(coreWhere)
          .orderBy(desc(submissions.createdAt))
          .limit(limit)
          .offset(offset),
        db.select({ count: sql<number>`count(*)::int` }).from(submissions).where(coreWhere),
        assignableQuery,
      ])
      const rows = coreRows.map((r) => ({
        ...r,
        clientContact: null, briefDetails: null, fileUrls: null, dueAt: null,
        quoteLane: null, quoteHours: null, quotePages: null, quoteDeadline: null,
        quoteBreakdown: null, quoteSentAt: null, paymentMethod: null,
        specialistFeeGhs: null, commissionGhs: null, referralCommissionGhs: null,
        revisionCount: 0, integrityFlag: false, integrityReason: null,
        refundStatus: 'none', refundAmountGhs: null, source: null, campaign: null,
        consentAt: null, consentVersion: null, referredBy: null,
        submittedAt: null, submittedBy: null, reviewRound: 1,
        selfReferralFlag: false, selfReferralReason: null,
        integrityReviewedAt: null, integrityReviewedBy: null,
      }))
      return NextResponse.json({ rows, total: Number(coreCount[0]?.count ?? 0), assignable, degraded: true, missing })
    } catch (fallbackError) {
      console.error('Ticket list degraded fallback failed:', fallbackError)
      return NextResponse.json({ error: 'Could not load tickets.' }, { status: 500 })
    }
  }
}

export async function POST(request: Request) {
  const allowed = await guard('manage_tickets')
  if (!allowed.ok) return allowed.response
  const { user } = allowed

  const body = await request.json().catch(() => null)
  const action = body?.action
  const ids: number[] = Array.isArray(body?.ids)
    ? body.ids.map(Number).filter((id: number) => Number.isInteger(id) && id > 0).slice(0, 200)
    : []
  if (!ids.length) return NextResponse.json({ error: 'Select at least one ticket.' }, { status: 400 })

  try {
    if (action === 'assign') {
      const targetId = Number(body?.assignedTo)
      if (!Number.isInteger(targetId) || targetId < 1) return NextResponse.json({ error: 'Choose a specialist.' }, { status: 400 })
      const [target] = await db.select({ id: users.id, name: users.name, role: users.role }).from(users).where(and(eq(users.id, targetId), eq(users.status, 'active'))).limit(1)
      if (!target) return NextResponse.json({ error: 'Specialist not found or inactive.' }, { status: 404 })

      const tickets = await db.select({ id: submissions.id, urgency: submissions.urgency, assignedTo: submissions.assignedTo, dueAt: submissions.dueAt, referredBy: submissions.referredBy, clientContact: submissions.clientContact }).from(submissions).where(inArray(submissions.id, ids))
      const now = new Date()
      const selfRefByTicket = new Map<number, string>()
      for (const ticket of tickets) {
        const reason = await detectSelfReferral({ referredBy: ticket.referredBy, assignedTo: target.id, clientContact: ticket.clientContact })
        if (reason) selfRefByTicket.set(ticket.id, reason)
      }
      await db.transaction(async (tx) => {
        for (const ticket of tickets) {
          const selfRefReason = selfRefByTicket.get(ticket.id)
          await tx.update(submissions).set({
            assignedTo: target.id,
            assignedAt: now,
            dueAt: ticket.dueAt ?? dueDateFrom(ticket.urgency, now),
            status: ticket.assignedTo ? undefined : 'Assigned',
            ...(selfRefReason ? { selfReferralFlag: true, selfReferralReason: selfRefReason } : {}),
          }).where(eq(submissions.id, ticket.id))
          await tx.insert(ticketEvents).values({
            submissionId: ticket.id,
            actorId: user.id,
            actorName: user.name,
            type: 'assigned',
            fromValue: ticket.assignedTo ? String(ticket.assignedTo) : null,
            toValue: target.name,
          })
        }
      })
      await notifyIfPref(target.id, 'ticketAssigned', {
        title: 'New assignments',
        body: `${tickets.length} ticket(s) assigned to you`,
        url: '/agent/dashboard',
        tag: 'assignment',
      })
      await audit({ actor: user, action: 'ticket.bulk_assign', entity: 'submission', entityId: ids.join(','), detail: { ids, assignedTo: target.id }, request })
      return NextResponse.json({ ok: true, updated: tickets.length })
    }

    if (action === 'status') {
      const status = body?.status
      if (!isTicketStatus(status)) return NextResponse.json({ error: 'Choose a valid status.' }, { status: 400 })
      const tickets = await db.select({ id: submissions.id, status: submissions.status }).from(submissions).where(inArray(submissions.id, ids))
      await db.transaction(async (tx) => {
        for (const ticket of tickets) {
          await tx.update(submissions).set({ status }).where(eq(submissions.id, ticket.id))
          await tx.insert(ticketEvents).values({
            submissionId: ticket.id,
            actorId: user.id,
            actorName: user.name,
            type: 'status',
            fromValue: ticket.status,
            toValue: status,
          })
        }
      })
      await audit({ actor: user, action: 'ticket.bulk_status', entity: 'submission', entityId: ids.join(','), detail: { ids, status }, request })
      return NextResponse.json({ ok: true, updated: tickets.length })
    }

    return NextResponse.json({ error: 'Unknown bulk action.' }, { status: 400 })
  } catch (error) {
    console.error('Ticket bulk action failed:', error)
    return NextResponse.json({ error: 'Could not update the selected tickets.' }, { status: 500 })
  }
}
