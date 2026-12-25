import { NextResponse } from 'next/server'
import { and, eq, gte } from 'drizzle-orm'
import { db, pool } from '@/lib/db'
import { auditLogs } from '@/lib/db/schema'
import { loadNotificationConfig } from '@/lib/notification-config'
import { emailConfigured, sendEmail } from '@/lib/email'
import { reconcileRecentPaystackTransactions } from '@/lib/paystack'
import { pruneExpiredIdempotencyKeys } from '@/lib/idempotency'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const EFFECTIVE_DUE = `coalesce(s.due_at, s.created_at + case
  when coalesce(s.urgency, '') ilike '%6 hour%' then interval '6 hours'
  when coalesce(s.urgency, '') ilike '%24 hour%' then interval '24 hours'
  when coalesce(s.urgency, '') ilike '%48 hour%' then interval '48 hours'
  else interval '96 hours' end)`

type AlertRow = {
  id: number
  ticket_id: string
  title: string | null
  service_type: string | null
  assignee_name: string | null
  effective_due: Date | string
}

type Level = '24h' | '6h'

/**
 * Daily deadline sweep (see vercel.json — Vercel Hobby allows at most one
 * cron run per day per job). The dashboard always shows the same warnings;
 * this cron only adds the optional email copy. Each ticket receives
 * at most one alert per level per day (deduped via the audit log), so reruns
 * and manual invocations cannot spam the team. On the daily schedule the
 * 24h/6h levels simply become that morning's digest groups.
 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET
  if (!secret || request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  }

  // Group 1: daily payment reconciliation + expired idempotency cleanup.
  // Runs before the alert-channel early returns so a quiet inbox can never
  // silently skip the money check.
  let paymentReconciliation: unknown = { skipped: true }
  try {
    const [reconciled, prunedIdempotencyKeys] = await Promise.all([
      reconcileRecentPaystackTransactions(100).catch(() => null),
      pruneExpiredIdempotencyKeys().catch(() => 0),
    ])
    paymentReconciliation = reconciled ? { ...reconciled, prunedIdempotencyKeys } : { skipped: true, prunedIdempotencyKeys }
  } catch (error) {
    logError('Payment reconciliation failed:')
    paymentReconciliation = { skipped: true, error: 'reconciliation_failed' }
  }

  const config = await loadNotificationConfig()
  const levels: Level[] = []
  if (config.deadline24h) levels.push('24h')
  if (config.deadline6h) levels.push('6h')
  if (!levels.length) return NextResponse.json({ sent: 0, reason: 'deadline alerts disabled', paymentReconciliation })

  const channel = config.email ? 'email' : null
  if (!channel) return NextResponse.json({ sent: 0, reason: 'no delivery channel enabled', paymentReconciliation })
  if (!emailConfigured() || !config.recipients) {
    return NextResponse.json({ sent: 0, reason: 'email is not configured', paymentReconciliation })
  }

  try {
    const result = await pool.query<AlertRow>(
      `select s.id, s.ticket_id, s.title, s.service_type, u.name as assignee_name,
        ${EFFECTIVE_DUE} as effective_due
       from submissions s left join users u on u.id = s.assigned_to
       where s.paid_at is null
         and coalesce(s.status, '') !~* 'delivered|complete|paid|cancel'
         and ${EFFECTIVE_DUE} < now() + interval '24 hours'
         and ${EFFECTIVE_DUE} > now() - interval '1 hour'
       order by ${EFFECTIVE_DUE} asc
       limit 200`,
    )

    const since = new Date(Date.now() - 24 * 60 * 60 * 1000)
    const recent = await db
      .select({ entityId: auditLogs.entityId, detail: auditLogs.detail })
      .from(auditLogs)
      .where(and(eq(auditLogs.action, 'deadline.alert'), gte(auditLogs.createdAt, since)))
    const already = new Set(
      recent.map((row) => `${row.entityId}:${(row.detail as { level?: string } | null)?.level || ''}`),
    )

    const now = Date.now()
    const grouped: Record<Level, AlertRow[]> = { '24h': [], '6h': [] }
    for (const row of result.rows) {
      const due = new Date(row.effective_due).getTime()
      if (!Number.isFinite(due)) continue
      const hours = (due - now) / 3_600_000
      // Pick the tightest enabled level that applies.
      const level: Level | null = hours <= 6 && levels.includes('6h') ? '6h' : hours <= 24 && levels.includes('24h') ? '24h' : null
      if (!level) continue
      if (already.has(`${row.id}:${level}`)) continue
      grouped[level].push(row)
    }

    let sent = 0
    for (const level of levels) {
      const rows = grouped[level]
      if (!rows.length) continue
      const title = level === '6h' ? 'Tickets due within 6 hours' : 'Tickets due within 24 hours'
      const lines = rows.map((row) => {
        const due = new Date(row.effective_due)
        return `${row.ticket_id} · ${row.title || row.service_type || 'Brief'} · due ${due.toISOString()}${row.assignee_name ? ` · ${row.assignee_name}` : ' · unassigned'}`
      })
      const text = `${title}\n\n${lines.join('\n')}\n\nOpen the dashboard: /dashboard?tab=Tickets`

      const delivered = await sendEmail({
        to: config.recipients.split(/[;,]/).map((value) => value.trim()).filter(Boolean),
        subject: `Gemini Nexus · ${title} (${rows.length})`,
        html: `<p>${title}:</p><ul>${rows.map((row) => `<li>${escapeHtml(row.ticket_id)} · ${escapeHtml(row.title || row.service_type || 'Brief')} · due ${new Date(row.effective_due).toISOString()}${row.assignee_name ? ` · ${escapeHtml(row.assignee_name)}` : ' · unassigned'}</li>`).join('')}</ul><p><a href="/dashboard?tab=Tickets">Open the dashboard</a></p>`,
      })

      if (!delivered) continue
      sent += rows.length
      await db.insert(auditLogs).values(
        rows.map((row) => ({
          actorEmail: 'system@cron',
          actorRole: 'system',
          action: 'deadline.alert',
          entity: 'submission',
          entityId: String(row.id),
          detail: { level, channel, ticketId: row.ticket_id },
        })),
      )
    }

    return NextResponse.json({ sent, checked: result.rows.length, channel, paymentReconciliation })
  } catch (error) {
    logError('Deadline alert sweep failed:')
    return NextResponse.json({ error: 'Deadline alert sweep failed.' }, { status: 500 })
  }
}

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (character) => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
  })[character]!)
}
