import { eq, sql } from 'drizzle-orm'
import { jsonSchema, stepCountIs, streamText, tool } from 'ai'
import { db, pool } from '@/lib/db'
import { submissions, users } from '@/lib/db/schema'
import { audit } from '@/lib/audit'
import { can, principalOf, type Capability } from '@/lib/authz'
import type { AppUser } from '@/lib/auth'
import { agentAvailability, copilotTierRank, frameData, loadAgentConfig, logRun, makeGatewayModel, UNTRUSTED_RULE, type CopilotTier, type ServedRef } from '@/lib/agents/shared'
import { hasGranular, loadEffectivePermissions, rolesEngineEnabled } from '@/lib/authz-db'
import { clientCodeFor } from '@/lib/agents/triage'
import { proposeAction } from '@/lib/agents/copilot-actions'
import { audienceForRole, searchManual } from '@/lib/manual-md'
import { loadOperationsConfig } from '@/lib/operations'

export type CopilotMessage = { role: 'user' | 'assistant'; content: string }

/**
 * Copilot tiers (least to most powerful):
 *  - read:  answer questions with read-only tools (no propose_action tool).
 *  - draft: + draft-reply proposals, and status proposals on own tickets.
 *  - act:   + assign/status proposals for confirmation (admin/owner).
 * The effective tier is the user's tier capped by the owner-set
 * config.agents.copilot.tierCap. Nothing executes without human confirm.
 */
export function copilotTierForUser(user: AppUser): CopilotTier {
  if (can(user.role, 'manage_tickets')) return 'act'
  if (principalOf(user.role) === 'specialist') return 'draft'
  return 'read'
}

export function capCopilotTier(userTier: CopilotTier, cap?: CopilotTier | null): CopilotTier {
  if (!cap) return userTier
  return copilotTierRank(userTier) <= copilotTierRank(cap) ? userTier : cap
}
type Ref = { label: string; href: string }

const PERIODS: Record<string, string> = { today: '1 day', week: '7 days', month: '30 days' }

async function assigneeName(id: number | null): Promise<string | null> {
  if (!id) return null
  const [user] = await db.select({ name: users.name }).from(users).where(eq(users.id, id)).limit(1)
  return user?.name ?? null
}

export function buildCopilotTools(user: AppUser, tier: CopilotTier = copilotTierForUser(user)) {
  const mayReveal = can(user.role, 'reveal_contacts')
  const revealed: string[] = []
  const principal = principalOf(user.role)
  const notPermitted = (capability: string) => ({ error: 'not_permitted', capability, message: 'You do not have permission for that. Ask an owner or admin.' })

  const get_ticket = tool({
    description: 'Get one ticket by its ticket number (e.g. AC-2612-001) or numeric id. Returns a summary with a citation link. Contact details are included only if the caller may reveal contacts (logged).',
    inputSchema: jsonSchema({
      type: 'object',
      properties: {
        ticketId: { type: 'string', description: 'Ticket number like AC-2612-001' },
        id: { type: 'number', description: 'Numeric ticket id' },
      },
      additionalProperties: false,
    }) as never,
    execute: async (args: { ticketId?: string; id?: number }) => {
      const row = args.id
        ? (await db.select().from(submissions).where(eq(submissions.id, args.id)).limit(1))[0]
        : args.ticketId
          ? (await db.select().from(submissions).where(eq(submissions.ticketId, args.ticketId.toUpperCase())).limit(1))[0]
          : undefined
      if (!row) return { error: 'not_found' }
      if (principal === 'specialist' && row.assignedTo !== user.id) return { error: 'not_found' }
      if (mayReveal) revealed.push(row.ticketId)
      return {
        ticketId: row.ticketId,
        title: row.title,
        serviceType: row.serviceType,
        lane: row.category,
        status: row.status,
        priceGhs: row.priceGhs,
        paidAt: row.paidAt,
        dueAt: row.dueAt,
        createdAt: row.createdAt,
        assignee: await assigneeName(row.assignedTo),
        revisionCount: row.revisionCount,
        integrityFlag: row.integrityFlag,
        source: row.source,
        clientCode: clientCodeFor(row.clientContact, row.id),
        ...(mayReveal ? { clientContact: row.clientContact } : {}),
        refs: [{ label: row.ticketId, href: '/dashboard?tab=Tickets' } satisfies Ref],
      }
    },
  })

  const search_tickets = tool({
    description: 'Search tickets by ID fragment, title or service. Returns summaries with citation links.',
    inputSchema: jsonSchema({
      type: 'object',
      properties: {
        q: { type: 'string' },
        limit: { type: 'number' },
      },
      required: ['q'],
      additionalProperties: false,
    }) as never,
    execute: async (args: { q: string; limit?: number }) => {
      const like = `%${args.q.slice(0, 80)}%`
      const scope = principal === 'specialist' ? `and assigned_to = ${Number(user.id)}` : ''
      const rows = await pool.query<{ id: number; ticket_id: string; title: string | null; service_type: string; status: string | null; category: string }>(
        `select id, ticket_id, title, service_type, status, category from submissions
         where (ticket_id ilike $1 or coalesce(title, '') ilike $1 or service_type ilike $1) ${scope}
         order by created_at desc limit $2`,
        [like, Math.min(20, Math.max(1, Math.round(args.limit || 8)))],
      )
      return {
        tickets: rows.rows.map((r) => ({ ticketId: r.ticket_id, title: r.title, service: r.service_type, lane: r.category, status: r.status })),
        refs: rows.rows.map((r) => ({ label: r.ticket_id, href: '/dashboard?tab=Tickets' } satisfies Ref)),
      }
    },
  })

  const get_kpis = tool({
    description: 'Headline KPIs for a period (today / week / month): briefs created, quotes accepted, paid jobs, paid revenue (refunds excluded), conversion.',
    inputSchema: jsonSchema({
      type: 'object',
      properties: { period: { type: 'string', description: 'today | week | month' } },
      required: ['period'],
      additionalProperties: false,
    }) as never,
    execute: async (args: { period: string }) => {
      if (!can(user.role, 'view_reports')) return notPermitted('view_reports')
      const interval = PERIODS[args.period] || PERIODS.month
      const result = await pool.query<{ briefs: number; accepted: number; paid: number; revenue: number }>(
        `select
           count(*) filter (where created_at >= now() - interval '${interval}')::int as briefs,
           count(*) filter (where created_at >= now() - interval '${interval}' and assigned_to is not null and price_ghs is not null and price_ghs > 0)::int as accepted,
           count(*) filter (where paid_at >= now() - interval '${interval}')::int as paid,
           greatest(coalesce(sum(price_ghs) filter (where paid_at >= now() - interval '${interval}'), 0)
             - coalesce(sum(refund_amount_ghs) filter (where paid_at >= now() - interval '${interval}' and refund_status in ('refunded', 'disputed')), 0), 0)::float as revenue
         from submissions`,
      )
      const k = result.rows[0]
      return {
        period: args.period,
        briefsCreated: k?.briefs ?? 0,
        quotesAccepted: k?.accepted ?? 0,
        paidJobs: k?.paid ?? 0,
        revenueGhs: k?.revenue ?? 0,
        refs: [{ label: 'Reports', href: '/dashboard?tab=Reports' } satisfies Ref],
      }
    },
  })

  const revenue_by_source = tool({
    description: 'Paid revenue (refunds excluded) grouped by intake source for a period.',
    inputSchema: jsonSchema({
      type: 'object',
      properties: { period: { type: 'string', description: 'today | week | month' } },
      required: ['period'],
      additionalProperties: false,
    }) as never,
    execute: async (args: { period: string }) => {
      if (!can(user.role, 'view_reports')) return notPermitted('view_reports')
      const interval = PERIODS[args.period] || PERIODS.month
      const result = await pool.query<{ source: string; paid: number; revenue: number }>(
        `select coalesce(nullif(trim(source), ''), 'Direct') as source,
           count(*) filter (where paid_at is not null)::int as paid,
           greatest(coalesce(sum(price_ghs) filter (where paid_at is not null), 0)
             - coalesce(sum(refund_amount_ghs) filter (where paid_at is not null and refund_status in ('refunded', 'disputed')), 0), 0)::float as revenue
         from submissions
         where created_at >= now() - interval '${interval}'
         group by 1 order by revenue desc`,
      )
      return { period: args.period, sources: result.rows, refs: [{ label: 'Reports', href: '/dashboard?tab=Reports' } satisfies Ref] }
    },
  })

  const specialist_workload = tool({
    description: 'Active/open ticket counts per specialist (plus paid completions in the last 30 days).',
    inputSchema: jsonSchema({ type: 'object', properties: {}, additionalProperties: false }) as never,
    execute: async () => {
      const result = await pool.query<{ name: string; active: number; completed_30d: number }>(
        `select u.name,
           count(s.id) filter (where s.paid_at is null and coalesce(s.status, '') !~* 'delivered|complete|paid|cancel')::int as active,
           count(s.id) filter (where s.paid_at >= now() - interval '30 days')::int as completed_30d
         from users u left join submissions s on s.assigned_to = u.id
         where u.status = 'active' and u.role in ('field_specialist', 'super_admin', 'admin', 'academic_lead', 'it_graphics_lead')
         group by u.id, u.name order by active desc, u.name asc`,
      )
      return { specialists: result.rows }
    },
  })

  const list_overdue = tool({
    description: 'Open tickets past their deadline, most overdue first, with citation links.',
    inputSchema: jsonSchema({
      type: 'object',
      properties: { limit: { type: 'number' } },
      additionalProperties: false,
    }) as never,
    execute: async (args: { limit?: number }) => {
      const result = await pool.query<{ id: number; ticket_id: string; title: string | null; status: string | null; due_at: string; assignee: string | null }>(
        `select s.id, s.ticket_id, s.title, s.status, s.due_at::text as due_at, u.name as assignee
         from submissions s left join users u on u.id = s.assigned_to
         where s.paid_at is null and coalesce(s.status, '') !~* 'delivered|complete|paid|cancel'
           and s.due_at is not null and s.due_at < now() ${principal === 'specialist' ? `and s.assigned_to = ${Number(user.id)}` : ''}
         order by s.due_at asc limit $1`,
        [Math.min(25, Math.max(1, Math.round(args.limit || 10)))],
      )
      return {
        overdue: result.rows,
        refs: result.rows.map((r) => ({ label: r.ticket_id, href: '/dashboard?tab=Tickets' } satisfies Ref)),
      }
    },
  })

  const list_due_within = tool({
    description: 'Tickets due within the next N hours (not yet delivered/paid).',
    inputSchema: jsonSchema({
      type: 'object',
      properties: { hours: { type: 'number', description: 'Window in hours, 1-168' } },
      required: ['hours'],
      additionalProperties: false,
    }) as never,
    execute: async (args: { hours: number }) => {
      const hours = Math.min(168, Math.max(1, Math.round(args.hours || 24)))
      const result = await pool.query<{ id: number; ticket_id: string; title: string | null; status: string | null; due_at: string; assignee: string | null }>(
        `select s.id, s.ticket_id, s.title, s.status, s.due_at::text as due_at, u.name as assignee
         from submissions s left join users u on u.id = s.assigned_to
         where s.paid_at is null and coalesce(s.status, '') !~* 'delivered|complete|paid|cancel'
           and s.due_at is not null and s.due_at >= now() and s.due_at <= now() + ($1 || ' hours')::interval
           ${principal === 'specialist' ? `and s.assigned_to = ${Number(user.id)}` : ''}
         order by s.due_at asc limit 15`,
        [hours],
      )
      return {
        hours,
        tickets: result.rows,
        refs: result.rows.map((r) => ({ label: r.ticket_id, href: '/dashboard?tab=Tickets' } satisfies Ref)),
      }
    },
  })

  const unpaid_specialist_fees = tool({
    description: 'Unpaid specialist fees by specialist (recorded fees on paid tickets not yet settled). Requires payment permission.',
    inputSchema: jsonSchema({ type: 'object', properties: {}, additionalProperties: false }) as never,
    execute: async () => {
      if (!can(user.role, 'record_payments')) return notPermitted('record_payments')
      const result = await pool.query<{ specialist: string; tickets: number; total_fee: number }>(
        `select u.name as specialist, count(*)::int as tickets, coalesce(sum(s.specialist_fee_ghs), 0)::float as total_fee
         from submissions s join users u on u.id = s.assigned_to
         where s.assigned_to is not null and s.specialist_fee_ghs is not null and s.specialist_fee_ghs > 0
           and s.payout_reference is null and s.paid_at is not null
         group by u.id, u.name order by total_fee desc`,
      )
      return { specialists: result.rows, refs: [{ label: 'Reports', href: '/dashboard?tab=Reports' } satisfies Ref] }
    },
  })

  const pending_applications = tool({
    description: 'Count/list participation applications waiting for a decision. Requires user-management permission.',
    inputSchema: jsonSchema({ type: 'object', properties: {}, additionalProperties: false }) as never,
    execute: async () => {
      if (!can(user.role, 'manage_users')) return notPermitted('manage_users')
      const result = await pool.query<{ id: number; name: string; referrer_status: string; worker_status: string; created_at: string }>(
        `select id, name, referrer_status, worker_status, created_at::text as created_at
         from users where referrer_status = 'pending' or worker_status = 'pending'
         order by created_at asc limit 15`,
      )
      return { count: result.rows.length, applications: result.rows, refs: [{ label: 'People', href: '/dashboard?tab=People' } satisfies Ref] }
    },
  })

  const explain_status = tool({
    description: 'Explain what a ticket status means and what happens next, based on the ticket fields (deterministic).',
    inputSchema: jsonSchema({
      type: 'object',
      properties: { ticketId: { type: 'string' } },
      required: ['ticketId'],
      additionalProperties: false,
    }) as never,
    execute: async (args: { ticketId: string }) => {
      const [row] = await db.select({
        id: submissions.id, ticketId: submissions.ticketId, status: submissions.status,
        assignedTo: submissions.assignedTo, dueAt: submissions.dueAt, paidAt: submissions.paidAt,
        revisionCount: submissions.revisionCount, clientSignoffAt: submissions.clientSignoffAt,
        commissionStatus: submissions.commissionStatus, integrityFlag: submissions.integrityFlag,
      }).from(submissions).where(eq(submissions.ticketId, args.ticketId.toUpperCase())).limit(1)
      if (!row) return { error: 'not_found' }
      if (principal === 'specialist' && row.assignedTo !== user.id) return { error: 'not_found' }
      const ops = await loadOperationsConfig()
      const meanings: Record<string, { meaning: string; next: string }> = {
        'Pending Quote': { meaning: 'New brief awaiting a price.', next: 'Build the quote in the drawer, then assign a specialist.' },
        'Quoted': { meaning: 'Price saved; waiting for the client to confirm and an assignee.', next: 'Assign a specialist (sets the deadline).' },
        'Assigned': { meaning: 'A specialist owns the work; deadline set from urgency.', next: 'Specialist works through the requirements checklist.' },
        'In Progress': { meaning: 'Work is under way.', next: 'Specialist completes the 4-point QA checklist, then marks Delivered.' },
        'In review': { meaning: 'The specialist has submitted finished work; an admin/lane lead is reviewing it.', next: 'Reviewer approves or requests changes in the Deliverables panel.' },
        'Changes Requested': { meaning: 'The reviewer asked for changes; the ticket is back with the specialist.', next: 'Specialist uploads a revised version (next round) and resubmits.' },
        'Approved': { meaning: 'Review passed; the client can download the files on Track and the ticket can be marked Delivered.', next: 'Mark Delivered, then the client signs off to release commissions.' },
        'Revision': { meaning: 'Changes were requested; revision rounds are counted.', next: 'Address the feedback; rounds beyond the included allowance are flagged.' },
        'Delivered': { meaning: 'QA passed and handed over; awaiting payment/sign-off.', next: 'Record payment, then client sign-off releases commissions.' },
        'Paid': { meaning: 'Client paid; commissions clear after client sign-off.', next: 'Settle specialist fees and agent commissions in payout runs.' },
        'Cancelled': { meaning: 'Closed without completion or payment.', next: 'Nothing further unless reopened by an admin.' },
      }
      const info = meanings[row.status || ''] || { meaning: 'Current stage of this ticket.', next: 'Check the ticket drawer for the next step.' }
      const overdue = !!row.dueAt && row.dueAt.getTime() < Date.now() && !/delivered|paid|cancel/i.test(row.status || '')
      return {
        ticketId: row.ticketId,
        status: row.status,
        meaning: info.meaning,
        nextStep: info.next,
        overdue,
        dueAt: row.dueAt,
        revisionCount: row.revisionCount,
        revisionRoundsIncluded: ops.revisionRoundsIncluded,
        extraRevisionRounds: row.revisionCount > ops.revisionRoundsIncluded && /revision/i.test(row.status || ''),
        refs: [{ label: row.ticketId, href: '/dashboard?tab=Tickets' } satisfies Ref],
      }
    },
  })

  const search_manual = tool({
    description: 'Search the in-app manual (owner/admin, specialist and agent editions) for how-to questions. Returns matching sections with links.',
    inputSchema: jsonSchema({
      type: 'object',
      properties: { query: { type: 'string' } },
      required: ['query'],
      additionalProperties: false,
    }) as never,
    execute: async (args: { query: string }) => {
      const audience = audienceForRole(user.role)
      const hits = searchManual(audience, args.query, 5)
      return { hits: hits.map((h) => ({ ...h, href: `/dashboard/help?slug=${h.slug}` })) }
    },
  })

  const propose_action = tool({
    description: 'Propose an action for the admin to confirm: assign a ticket, change a status, or draft a canned reply. Nothing changes until the person clicks Confirm on the proposal card.',
    inputSchema: jsonSchema({
      type: 'object',
      properties: {
        actionType: { type: 'string', description: 'assign | status | draft_reply' },
        ticketId: { type: 'string', description: 'Ticket number like AC-2612-001' },
        specialistId: { type: 'number', description: 'For assign: the specialist user id' },
        status: { type: 'string', description: 'For status: the new status' },
        templateTitle: { type: 'string', description: 'For draft_reply: exact canned template title' },
      },
      required: ['actionType', 'ticketId'],
      additionalProperties: false,
    }) as never,
    execute: async (args: { actionType: string; ticketId: string; specialistId?: number; status?: string; templateTitle?: string }) => {
      if (args.actionType !== 'assign' && args.actionType !== 'status' && args.actionType !== 'draft_reply') {
        return { error: 'unknown_action' }
      }
      if (tier === 'read') return notPermitted('ai.copilot')
      if (tier === 'draft' && args.actionType === 'assign') return notPermitted('tickets.assign')
      const outcome = await proposeAction(user, {
        actionType: args.actionType,
        ticketRef: args.ticketId,
        specialistId: args.specialistId ?? null,
        status: args.status ?? null,
        templateTitle: args.templateTitle ?? null,
      })
      if (!outcome.ok) return { error: outcome.error }
      return outcome.proposal
    },
  })

  const tools = {
    get_ticket, search_tickets, get_kpis, revenue_by_source, specialist_workload, list_overdue, list_due_within,
    unpaid_specialist_fees, pending_applications, explain_status, search_manual,
    ...(tier !== 'read' ? { propose_action } : {}),
  }
  return { tools, revealed }
}

export async function startCopilotRun(input: { messages: CopilotMessage[]; user: AppUser; context?: { page?: string | null; ticketId?: string | number | null } }) {
  const startedAt = Date.now()
  const config = await loadAgentConfig()
  const availability = await agentAvailability(config, 'copilot')
  if (!availability.ok) return { ok: false as const, reason: availability.reason || 'unavailable' }

  const modelId = config.agents.copilot.model
  const served: ServedRef = { current: modelId }
  const model = await makeGatewayModel(modelId, 'copilot', served)
  if (!model) return { ok: false as const, reason: 'no_key' }

  let tier = copilotTierForUser(input.user)
  if (await rolesEngineEnabled().catch(() => false)) {
    const perms = await loadEffectivePermissions(input.user.id, input.user.role).catch(() => null)
    if (perms) tier = hasGranular(perms, 'tickets.assign') ? 'act' : hasGranular(perms, 'tickets.view') ? 'draft' : 'read'
  }
  tier = capCopilotTier(tier, config.agents.copilot.tierCap)

  const { tools, revealed } = buildCopilotTools(input.user, tier)
  const lastUser = [...input.messages].reverse().find((m) => m.role === 'user')
  const inputSummary = lastUser?.content || ''
  let toolsUsed: string[] = []

  const result = streamText({
    model,
    system: [
      'You are the Gemini Nexus admin copilot. You are an AI assistant inside the staff dashboard.',
      UNTRUSTED_RULE,
      'You cannot change records directly, export data, delete data, or send messages. The only write path is propose_action (when available at this user\'s tier), which creates a proposal card a person must confirm — nothing is applied until they do. If asked for anything else, politely explain you cannot, and tell the admin exactly where in the dashboard that action lives (for example: Exports tab for downloads, the ticket drawer for edits, Clients tab for data tools).',
      'Every number you state must come from a tool call in this conversation — never estimate or invent figures.',
      'Cite your sources: mention ticket IDs as markdown links like [AC-2612-001](/dashboard?tab=Tickets), and name the figure/period for aggregates. Use a small markdown table for comparisons of 3+ rows.',
      'Client contact details are redacted unless a tool returned them (only when the admin is permitted to reveal). Never ask for passwords or tokens.',
      'Keep answers concise and practical. Times are GMT; money is GHS.',
    ].join('\n'),
    messages: [
      {
        role: 'system' as const,
        content: [
          `Current dashboard page: ${input.context?.page || 'unknown'}.`,
          input.context?.ticketId ? `Currently open ticket: ${input.context.ticketId}. When the admin says "this ticket", use that ticket.` : 'No ticket is currently open.',
          'For "how do I…" questions, call search_manual first, answer in short numbered steps, and link the manual section (its href). If search_manual finds nothing relevant, say "I could not find that in the manual." and do not guess.',
          `This user's copilot tier is "${tier}" (${tier === 'read' ? 'read-only tools; do not offer actions' : tier === 'draft' ? 'draft replies and own-ticket status proposals only; assignments need an admin' : 'assignment and status proposals allowed for confirmation'}).`,
          'For actions (assign, change status, draft a reply), call propose_action to create a proposal card. Never claim an action is done until the person confirms it in the UI. You cannot delete, export, refund, change settings, send messages, or run payouts — if asked, explain where in the dashboard that lives.',
        ].join(' '),
      },
      ...input.messages.map((m) => ({
        role: m.role,
        content: m.role === 'user' ? frameData('ADMIN MESSAGE', m.content) : m.content,
      })),
    ],
    tools,
    stopWhen: stepCountIs(8),
    maxOutputTokens: 900,
    temperature: 0.2,
    abortSignal: AbortSignal.timeout(30_000),
    onFinish: async (finish: any) => {
      const usage = (finish as { usage?: { inputTokens?: number; outputTokens?: number } }).usage
      const steps = (finish as { steps?: { toolCalls?: { toolName: string }[] }[] }).steps || []
      toolsUsed = steps.flatMap((s) => (s.toolCalls || []).map((tc) => tc.toolName))
      if (revealed.length) {
        await audit({
          actor: input.user,
          action: 'agent.copilot_reveal',
          entity: 'submission',
          entityId: revealed.join(','),
          detail: { tickets: revealed },
        }).catch(() => {})
      }
      await logRun({
        agent: 'copilot',
        userId: input.user.id,
        inputSummary,
        tools: toolsUsed,
        outputSummary: (finish as { text?: string }).text || null,
        model: served.current,
        tokensIn: usage?.inputTokens ?? null,
        tokensOut: usage?.outputTokens ?? null,
        durationMs: Date.now() - startedAt,
        status: 'ok',
      })
    },
  })

  return { ok: true as const, result, toolsUsedRef: () => toolsUsed }
}

export function copilotPermissions(user: AppUser): Capability[] {
  return can(user.role, 'reveal_contacts') ? ['reveal_contacts'] : []
}
