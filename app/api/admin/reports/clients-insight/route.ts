import { NextResponse } from 'next/server'
import { pool } from '@/lib/db'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { csvDownload, csvText, reportRange } from '@/lib/report-range'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type MonthRow = { month: string; new_clients: number; returning_clients: number }
type ClientRow = { client_code: string; tickets: number; lifetime_value_ghs: number; first_at: string; last_at: string }

const HAS_CONTACT = `client_contact is not null and trim(client_contact) <> ''`

export async function GET(request: Request) {
  const allowed = await guard('view_reports')
  if (!allowed.ok) return allowed.response
  const { user } = allowed

  const params = new URL(request.url).searchParams
  const { from, to } = reportRange(params)
  const format = params.get('format') === 'csv' ? 'csv' : 'json'

  try {
    const [monthly, clients] = await Promise.all([
      pool.query<MonthRow>(
        `with contacts as (
           select lower(trim(client_contact)) as ckey, min(created_at) as first_at
           from submissions where ${HAS_CONTACT} group by 1
         ), activity as (
           select lower(trim(client_contact)) as ckey, date_trunc('month', created_at) as month
           from submissions
           where ${HAS_CONTACT} and created_at >= $1::date and created_at < ($2::date + interval '1 day')
           group by 1, 2
         )
         select to_char(m.month, 'YYYY-MM') as month,
           (select count(*)::int from contacts c where date_trunc('month', c.first_at) = m.month) as new_clients,
           (select count(*)::int from activity a join contacts c on c.ckey = a.ckey where a.month = m.month and c.first_at < m.month) as returning_clients
         from (select distinct month from activity) m
         order by m.month`,
        [from, to],
      ),
      pool.query<ClientRow>(
        `select 'CL-' || upper(substr(md5(lower(trim(client_contact))), 1, 8)) as client_code,
           count(*)::int as tickets,
           greatest(coalesce(sum(price_ghs) filter (where paid_at is not null), 0) - coalesce(sum(refund_amount_ghs) filter (where paid_at is not null and refund_status in ('refunded', 'disputed')), 0), 0)::float as lifetime_value_ghs,
           min(created_at)::text as first_at, max(created_at)::text as last_at
         from submissions
         where ${HAS_CONTACT} and created_at >= $1::date and created_at < ($2::date + interval '1 day')
         group by lower(trim(client_contact))
         order by lifetime_value_ghs desc, tickets desc
         limit 100`,
        [from, to],
      ),
    ])

    if (format === 'csv') {
      await audit({ actor: user, action: 'report.export', entity: 'report', entityId: 'clients-insight', detail: { from, to, rows: clients.rows.length }, request })
      return csvDownload(`gemini-nexus-clients-${from}-to-${to}.csv`, csvText(
        ['Client code', 'Tickets', 'Lifetime value (GHS)', 'First ticket', 'Last ticket'],
        clients.rows.map((r) => [r.client_code, r.tickets, r.lifetime_value_ghs, r.first_at, r.last_at]),
      ))
    }

    return NextResponse.json({ from, to, monthly: monthly.rows, clients: clients.rows })
  } catch (error) {
    logError('Clients insight report failed:')
    return NextResponse.json({ error: 'Could not build the client insight report.' }, { status: 500 })
  }
}
