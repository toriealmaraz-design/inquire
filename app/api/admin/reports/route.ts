import { NextResponse } from 'next/server'
import { pool } from '@/lib/db'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'

function isoDate(value: string | null, fallback: Date) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return fallback.toISOString().slice(0, 10)
  const date = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(date.getTime()) ? fallback.toISOString().slice(0, 10) : value
}

export async function GET(request: Request) {
  const allowed = await guard('view_reports')
  if (!allowed.ok) return allowed.response
  const { user } = allowed

  const params = new URL(request.url).searchParams
  const to = isoDate(params.get('to'), new Date())
  const defaultFrom = new Date(Date.now() - 8 * 7 * 24 * 3_600_000)
  const from = isoDate(params.get('from'), defaultFrom)
  const format = params.get('format') === 'csv' ? 'csv' : 'json'

  try {
    const [weekly, summary, lanes] = await Promise.all([
      pool.query(
        `select date_trunc('week', s.paid_at)::date as week,
          greatest(coalesce(sum(s.price_ghs), 0) - coalesce(sum(s.refund_amount_ghs) filter (where s.refund_status in ('refunded', 'disputed')), 0), 0)::float as revenue_ghs,
          count(*)::int as jobs_paid
         from submissions s
         where s.paid_at >= $1::date and s.paid_at < ($2::date + interval '1 day')
         group by 1 order by 1`,
        [from, to],
      ),
      pool.query(
        `select
          greatest(coalesce(sum(s.price_ghs) filter (where s.paid_at is not null), 0) - coalesce(sum(s.refund_amount_ghs) filter (where s.paid_at is not null and s.refund_status in ('refunded', 'disputed')), 0), 0)::float as revenue_ghs,
          count(*)::int as tickets_created,
          count(*) filter (where s.paid_at is not null)::int as tickets_paid,
          coalesce(round(100.0 * count(*) filter (where s.paid_at is not null) / nullif(count(*), 0), 1), 0)::float as conversion_rate,
          coalesce(round(avg(extract(epoch from (s.paid_at - s.created_at)) / 3600.0) filter (where s.paid_at is not null), 1), 0)::float as avg_turnaround_hours,
          coalesce(round(avg(s.price_ghs) filter (where s.price_ghs is not null), 2), 0)::float as avg_ticket_value
         from submissions s
         where s.created_at >= $1::date and s.created_at < ($2::date + interval '1 day')`,
        [from, to],
      ),
      pool.query(
        `select s.category as lane, coalesce(sum(s.price_ghs), 0)::float as revenue_ghs, count(*)::int as tickets
         from submissions s
         where s.created_at >= $1::date and s.created_at < ($2::date + interval '1 day')
         group by s.category order by revenue_ghs desc limit 8`,
        [from, to],
      ),
    ])

    const payload = {
      from,
      to,
      summary: summary.rows[0] ?? {},
      weekly: weekly.rows,
      lanes: lanes.rows,
    }

    if (format === 'csv') {
      const lines = ['Week,Revenue (GHS),Tickets paid']
      for (const row of weekly.rows) lines.push(`${row.week},${row.revenue_ghs},${row.jobs_paid}`)
      lines.push('')
      lines.push(`From,${from}`)
      lines.push(`To,${to}`)
      lines.push(`Revenue (GHS),${payload.summary.revenue_ghs ?? 0}`)
      lines.push(`Tickets created,${payload.summary.tickets_created ?? 0}`)
      lines.push(`Tickets paid,${payload.summary.tickets_paid ?? 0}`)
      lines.push(`Conversion (%),${payload.summary.conversion_rate ?? 0}`)
      lines.push(`Average turnaround (hours),${payload.summary.avg_turnaround_hours ?? 0}`)
      await audit({ actor: user, action: 'report.export', entity: 'report', entityId: `${from}:${to}`, detail: { format }, request })
      return new NextResponse(`\ufeff${lines.join('\r\n')}`, {
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="gemini-nexus-report-${from}-to-${to}.csv"`,
        },
      })
    }

    return NextResponse.json(payload)
  } catch (error) {
    logError('Reports load failed:')
    return NextResponse.json({ error: 'Could not build the report.' }, { status: 500 })
  }
}
