import { NextResponse } from 'next/server'
import { pool } from '@/lib/db'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { csvDownload, csvText, reportRange } from '@/lib/report-range'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type TicketRow = {
  ticket_id: string
  lane: string
  specialist: string
  price_ghs: number
  specialist_fee_ghs: number
  commissions_ghs: number
  net_margin_ghs: number
  created_at: string
}
type AggRow = { key: string; tickets: number; gross_ghs: number; fees_ghs: number; commissions_ghs: number; net_ghs: number }

const CALC = `
  with calc as (
    select s.ticket_id, s.created_at, s.category as lane, s.assigned_to,
      s.price_ghs::float as price_ghs,
      coalesce(s.specialist_fee_ghs, 0)::float as fee,
      (coalesce(s.commission_ghs, 0) + coalesce(s.referral_commission_ghs, 0))::float as commissions,
      (s.price_ghs - coalesce(s.specialist_fee_ghs, 0) - coalesce(s.commission_ghs, 0) - coalesce(s.referral_commission_ghs, 0) - coalesce(case when s.refund_status in ('refunded', 'disputed') then s.refund_amount_ghs else 0 end, 0))::float as net
    from submissions s
    where s.price_ghs is not null
      and s.created_at >= $1::date and s.created_at < ($2::date + interval '1 day')
  )`

export async function GET(request: Request) {
  const allowed = await guard('view_reports')
  if (!allowed.ok) return allowed.response
  const { user } = allowed

  const params = new URL(request.url).searchParams
  const { from, to } = reportRange(params)
  const format = params.get('format') === 'csv' ? 'csv' : 'json'

  try {
    const [tickets, lanes, specialists] = await Promise.all([
      pool.query<TicketRow>(
        `${CALC}
         select c.ticket_id, c.lane, coalesce(u.name, 'Unassigned') as specialist,
           c.price_ghs, c.fee as specialist_fee_ghs, c.commissions as commissions_ghs, c.net as net_margin_ghs,
           c.created_at::text as created_at
         from calc c left join users u on u.id = c.assigned_to
         order by c.created_at desc limit 200`,
        [from, to],
      ),
      pool.query<AggRow>(
        `${CALC}
         select lane as key, count(*)::int as tickets,
           coalesce(sum(price_ghs), 0)::float as gross_ghs,
           coalesce(sum(fee), 0)::float as fees_ghs,
           coalesce(sum(commissions), 0)::float as commissions_ghs,
           coalesce(sum(net), 0)::float as net_ghs
         from calc group by lane order by net_ghs desc`,
        [from, to],
      ),
      pool.query<AggRow>(
        `${CALC}
         select coalesce(u.name, 'Unassigned') as key, count(*)::int as tickets,
           coalesce(sum(c.price_ghs), 0)::float as gross_ghs,
           coalesce(sum(c.fee), 0)::float as fees_ghs,
           coalesce(sum(c.commissions), 0)::float as commissions_ghs,
           coalesce(sum(c.net), 0)::float as net_ghs
         from calc c left join users u on u.id = c.assigned_to
         group by 1 order by net_ghs desc`,
        [from, to],
      ),
    ])

    if (format === 'csv') {
      await audit({ actor: user, action: 'report.export', entity: 'report', entityId: 'margin', detail: { from, to, rows: tickets.rows.length }, request })
      return csvDownload(`gemini-nexus-margin-${from}-to-${to}.csv`, csvText(
        ['Ticket ID', 'Lane', 'Specialist', 'Price (GHS)', 'Specialist payout (GHS)', 'Commissions (GHS)', 'Net margin (GHS)', 'Created'],
        tickets.rows.map((r) => [r.ticket_id, r.lane, r.specialist, r.price_ghs, r.specialist_fee_ghs, r.commissions_ghs, r.net_margin_ghs, r.created_at]),
      ))
    }

    return NextResponse.json({ from, to, tickets: tickets.rows, byLane: lanes.rows, bySpecialist: specialists.rows })
  } catch (error) {
    logError('Margin report failed:')
    return NextResponse.json({ error: 'Could not build the margin report.' }, { status: 500 })
  }
}
