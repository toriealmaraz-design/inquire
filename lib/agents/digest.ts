import { generateText } from 'ai'
import { desc } from 'drizzle-orm'
import { db, pool } from '@/lib/db'
import { morningDigests } from '@/lib/db/schema'
import { sendEmail, emailConfigured } from '@/lib/email'
import { loadNotificationConfig } from '@/lib/notifications'
import { agentAvailability, loadAgentConfig, logRun, makeGatewayModel, UNTRUSTED_RULE, type ServedRef } from '@/lib/agents/shared'

type DigestTicket = {
  ticket_id: string
  lane: string
  status: string | null
  due_at: string
  assignee: string | null
  integrity_flag: boolean
}

function reasonFor(ticket: DigestTicket, now: Date): string[] {
  const reasons: string[] = []
  const due = new Date(ticket.due_at).getTime()
  const diffMs = due - now.getTime()
  if (diffMs < 0) {
    const hours = Math.round(-diffMs / 3_600_000)
    reasons.push(hours >= 24 ? `${Math.round(hours / 24)}d overdue` : `${hours}h overdue`)
  } else {
    const hours = Math.max(1, Math.round(diffMs / 3_600_000))
    reasons.push(`due in ${hours}h`)
  }
  reasons.push(ticket.assignee ? ticket.assignee : 'unassigned')
  if (ticket.integrity_flag) reasons.push('integrity review needed')
  return reasons
}

export async function runMorningDigest(opts?: { userId?: number | null }) {
  const startedAt = Date.now()
  const config = await loadAgentConfig()
  const availability = await agentAvailability(config, 'digest')
  if (!availability.ok) return { ok: false as const, reason: availability.reason || 'unavailable' }

  const modelId = config.agents.digest.model
  const served: ServedRef = { current: modelId }
  const model = await makeGatewayModel(modelId, 'digest', served)
  if (!model) return { ok: false as const, reason: 'no_key' }

  try {
    const now = new Date()
    const todayStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()))
    const yesterdayStart = new Date(todayStart.getTime() - 86_400_000)
    const digestDate = todayStart.toISOString().slice(0, 10)

    const open = `
      paid_at is null and coalesce(status, '') !~* 'delivered|complete|paid|cancel' and due_at is not null`
    const [overdueRows, dueSoonRows, kpis] = await Promise.all([
      pool.query<DigestTicket>(
        `select s.ticket_id, s.category as lane, s.status, s.due_at::text as due_at, u.name as assignee, s.integrity_flag
         from submissions s left join users u on u.id = s.assigned_to
         where ${open} and s.due_at < now() order by s.due_at asc limit 25`,
      ),
      pool.query<DigestTicket>(
        `select s.ticket_id, s.category as lane, s.status, s.due_at::text as due_at, u.name as assignee, s.integrity_flag
         from submissions s left join users u on u.id = s.assigned_to
         where ${open} and s.due_at >= now() and s.due_at <= now() + interval '24 hours'
         order by s.due_at asc limit 25`,
      ),
      pool.query<{ briefs: number; accepted: number; paid_jobs: number; revenue: number }>(
        `select
           count(*) filter (where created_at >= $1::date and created_at < $2::date)::int as briefs,
           count(*) filter (where created_at >= $1::date and created_at < $2::date and assigned_to is not null and price_ghs is not null)::int as accepted,
           count(*) filter (where paid_at >= $1::date and paid_at < $2::date)::int as paid_jobs,
           greatest(coalesce(sum(price_ghs) filter (where paid_at >= $1::date and paid_at < $2::date), 0)
             - coalesce(sum(refund_amount_ghs) filter (where paid_at >= $1::date and paid_at < $2::date and refund_status in ('refunded', 'disputed')), 0), 0)::float as revenue
         from submissions`,
        [yesterdayStart.toISOString().slice(0, 10), todayStart.toISOString().slice(0, 10)],
      ),
    ])

    const ranked = [
      ...overdueRows.rows.map((t) => ({ ticketId: t.ticket_id, lane: t.lane, dueAt: t.due_at, reasons: reasonFor(t, now) })),
      ...dueSoonRows.rows.map((t) => ({ ticketId: t.ticket_id, lane: t.lane, dueAt: t.due_at, reasons: reasonFor(t, now) })),
    ]
    const top3 = ranked.slice(0, 3)
    const k = kpis.rows[0] || { briefs: 0, accepted: 0, paid_jobs: 0, revenue: 0 }
    const stats = {
      overdueCount: overdueRows.rows.length,
      dueSoonCount: dueSoonRows.rows.length,
      atRisk: overdueRows.rows.length + dueSoonRows.rows.length,
      top3,
      yesterday: { briefs: k.briefs, accepted: k.accepted, paidJobs: k.paid_jobs, revenueGhs: k.revenue },
    }

    const result = await generateText({
      model,
      temperature: 0.3,
      maxOutputTokens: 350,
      abortSignal: AbortSignal.timeout(25_000),
      system: [
        'You write the Gemini Nexus morning digest for the admin team (Ghana, GMT).',
        UNTRUSTED_RULE,
        'Use ONLY the numbers and ticket facts supplied. Never invent amounts, counts or reasons.',
        'Format (max ~120 words): Line 1: at-risk count summary. Then "Top 3 to act on:" numbered list using the supplied reasons. Final line: "Yesterday:" briefs, paid jobs and revenue from the supplied KPIs.',
        'Plain English, short sentences. Money as GHS amounts from the data.',
      ].join('\n'),
      prompt: `Digest data (trusted system data):\n${JSON.stringify(stats)}`,
    })

    const content = result.text.trim()
    if (!content) throw new Error('Empty digest generated')

    await db.insert(morningDigests).values({ digestDate, content, stats })
      .onConflictDoUpdate({ target: morningDigests.digestDate, set: { content, stats } })

    // Optional delivery via the existing notification settings.
    const delivered = { email: false, whatsapp: false }
    try {
      const notify = await loadNotificationConfig()
      const html = `<p>${content.replace(/</g, '&lt;').replace(/\n/g, '<br>')}</p>`
      if (notify.email && notify.recipients && emailConfigured()) {
        delivered.email = await sendEmail({
          to: notify.recipients.split(/[;,]/).map((v) => v.trim()).filter(Boolean),
          subject: `Gemini Nexus morning digest — ${digestDate}`,
          html,
        })
      }
      if (notify.whatsapp && notify.whatsappWebhook) {
        const response = await fetch(notify.whatsappWebhook, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ text: `Morning digest — ${digestDate}\n\n${content}` }),
        })
        delivered.whatsapp = response.ok
      }
    } catch (error) {
      console.error('Digest delivery failed:', error)
    }

    const usage = (result as { usage?: { inputTokens?: number; outputTokens?: number } }).usage
    await logRun({
      agent: 'digest',
      userId: opts?.userId ?? null,
      inputSummary: `morning digest ${digestDate} (cron/manual)`,
      tools: ['list_overdue', 'list_due_within_24h', 'get_kpis'],
      outputSummary: content.slice(0, 200),
      model: served.current,
      tokensIn: usage?.inputTokens ?? null,
      tokensOut: usage?.outputTokens ?? null,
      durationMs: Date.now() - startedAt,
      status: 'ok',
    })

    return { ok: true as const, digestDate, content, stats, delivered }
  } catch (error) {
    console.error('Morning digest failed:', error)
    await logRun({
      agent: 'digest',
      userId: opts?.userId ?? null,
      inputSummary: 'morning digest',
      model: served.current,
      durationMs: Date.now() - startedAt,
      status: 'error',
      error: error instanceof Error ? error.message : 'unknown error',
    })
    return { ok: false as const, reason: 'error' }
  }
}

export async function latestDigest() {
  const [row] = await db.select().from(morningDigests).orderBy(desc(morningDigests.digestDate)).limit(1)
  return row ?? null
}
