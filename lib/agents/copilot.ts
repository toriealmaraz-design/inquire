import { eq, sql } from 'drizzle-orm'
import { jsonSchema, stepCountIs, streamText, tool } from 'ai'
import { db, pool } from '@/lib/db'
import { submissions, users } from '@/lib/db/schema'
import { audit } from '@/lib/audit'
import { can, type Capability } from '@/lib/authz'
import type { AppUser } from '@/lib/auth'
import { agentAvailability, frameData, loadAgentConfig, logRun, makeGatewayModel, UNTRUSTED_RULE } from '@/lib/agents/shared'
import { clientCodeFor } from '@/lib/agents/triage'

export type CopilotMessage = { role: 'user' | 'assistant'; content: string }
type Ref = { label: string; href: string }

const PERIODS: Record<string, string> = { today: '1 day', week: '7 days', month: '30 days' }

async function assigneeName(id: number | null): Promise<string | null> {
  if (!id) return null
  const [user] = await db.select({ name: users.name }).from(users).where(eq(users.id, id)).limit(1)
  return user?.name ?? null
}

function buildTools(user: AppUser) {
  const mayReveal = can(user.role, 'reveal_contacts')
  const revealed: string[] = []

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
      const rows = await pool.query<{ id: number; ticket_id: string; title: string | null; service_type: string; status: string | null; category: string }>(
        `select id, ticket_id, title, service_type, status, category from submissions
         where ticket_id ilike $1 or coalesce(title, '') ilike $1 or service_type ilike $1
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
           and s.due_at is not null and s.due_at < now()
         order by s.due_at asc limit $1`,
        [Math.min(25, Math.max(1, Math.round(args.limit || 10)))],
      )
      return {
        overdue: result.rows,
        refs: result.rows.map((r) => ({ label: r.ticket_id, href: '/dashboard?tab=Tickets' } satisfies Ref)),
      }
    },
  })

  return { tools: { get_ticket, search_tickets, get_kpis, revenue_by_source, specialist_workload, list_overdue }, revealed }
}

export async function startCopilotRun(input: { messages: CopilotMessage[]; user: AppUser }) {
  const startedAt = Date.now()
  const config = await loadAgentConfig()
  const availability = await agentAvailability(config, 'copilot')
  if (!availability.ok) return { ok: false as const, reason: availability.reason || 'unavailable' }

  const modelId = config.agents.copilot.model
  const model = await makeGatewayModel(modelId)
  if (!model) return { ok: false as const, reason: 'no_key' }

  const { tools, revealed } = buildTools(input.user)
  const lastUser = [...input.messages].reverse().find((m) => m.role === 'user')
  const inputSummary = lastUser?.content || ''
  let toolsUsed: string[] = []

  const result = streamText({
    model,
    system: [
      'You are the Gemini Nexus admin copilot. You are an AI assistant inside the staff dashboard.',
      UNTRUSTED_RULE,
      'You are READ-ONLY. You cannot export data, delete data, change records, or send messages. If asked to do any of those, politely explain you cannot, and tell the admin exactly where in the dashboard that action lives (for example: Exports tab for downloads, the ticket drawer for edits, Clients tab for data tools).',
      'Every number you state must come from a tool call in this conversation — never estimate or invent figures.',
      'Cite your sources: mention ticket IDs as markdown links like [AC-2612-001](/dashboard?tab=Tickets), and name the figure/period for aggregates. Use a small markdown table for comparisons of 3+ rows.',
      'Client contact details are redacted unless a tool returned them (only when the admin is permitted to reveal). Never ask for passwords or tokens.',
      'Keep answers concise and practical. Times are GMT; money is GHS.',
    ].join('\n'),
    messages: input.messages.map((m) => ({
      role: m.role,
      content: m.role === 'user' ? frameData('ADMIN MESSAGE', m.content) : m.content,
    })),
    tools,
    stopWhen: stepCountIs(8),
    maxOutputTokens: 900,
    temperature: 0.2,
    abortSignal: AbortSignal.timeout(30_000),
    onFinish: async (finish) => {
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
        model: modelId,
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
