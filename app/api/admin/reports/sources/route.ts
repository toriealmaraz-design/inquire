import { NextResponse } from 'next/server'
import { pool } from '@/lib/db'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { csvDownload, csvText, reportRange } from '@/lib/report-range'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Row = { key: string; briefs: number; accepted: number; paid: number; revenue_ghs: number }

const METRICS = `
  count(*)::int as briefs,
  count(*) filter (where assigned_to is not null and price_ghs is not null and price_ghs > 0)::int as accepted,
  count(*) filter (where paid_at is not null)::int as paid,
  greatest(coalesce(sum(price_ghs) filter (where paid_at is not null), 0) - coalesce(sum(refund_amount_ghs) filter (where paid_at is not null and refund_status in ('refunded', 'disputed')), 0), 0)::float as revenue_ghs`

export async function GET(request: Request) {
  const allowed = await guard('view_reports')
  if (!allowed.ok) return allowed.response
  const { user } = allowed

  const params = new URL(request.url).searchParams
  const { from, to } = reportRange(params)
  const format = params.get('format') === 'csv' ? 'csv' : 'json'
  const range = `created_at >= $1::date and created_at < ($2::date + interval '1 day')`

  try {
    const [sources, campaigns] = await Promise.all([
      pool.query<Row>(
        `select coalesce(nullif(trim(source), ''), 'Direct') as key, ${METRICS}
         from submissions where ${range} group by 1 order by briefs desc, revenue_ghs desc`,
        [from, to],
      ),
      pool.query<Row>(
        `select trim(campaign) as key, ${METRICS}
         from submissions where ${range} and campaign is not null and trim(campaign) <> ''
         group by 1 order by briefs desc, revenue_ghs desc`,
        [from, to],
      ),
    ])

    if (format === 'csv') {
      const rows: (string | number | null)[][] = [
        ...sources.rows.map((r) => ['source', r.key, r.briefs, r.accepted, r.paid, r.revenue_ghs]),
        ...campaigns.rows.map((r) => ['campaign', r.key, r.briefs, r.accepted, r.paid, r.revenue_ghs]),
      ]
      await audit({ actor: user, action: 'report.export', entity: 'report', entityId: 'sources', detail: { from, to, rows: rows.length }, request })
      return csvDownload(`gemini-nexus-sources-${from}-to-${to}.csv`, csvText(
        ['Dimension', 'Source / campaign', 'Briefs', 'Quotes accepted', 'Paid jobs', 'Revenue (GHS)'],
        rows,
      ))
    }

    return NextResponse.json({ from, to, bySource: sources.rows, byCampaign: campaigns.rows })
  } catch (error) {
    logError('Sources report failed:')
    return NextResponse.json({ error: 'Could not build the sources report.' }, { status: 500 })
  }
}
