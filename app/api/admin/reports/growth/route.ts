import { NextResponse } from 'next/server'
import { pool } from '@/lib/db'
import { guard } from '@/lib/authz-server'
import { audit } from '@/lib/audit'
import { conversionPercent } from '@/lib/growth-core'
import { csvDownload, csvText, reportRange } from '@/lib/report-range'
import { logError } from '@/lib/log'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type FunnelRow = {
  landing_views: number
  intake_views: number
  referral_clicks: number
  submitted_events: number
}

type SourceEventRow = { key: string; landing_views: number; intake_views: number; referral_clicks: number }
type SourceBriefRow = { key: string; briefs: number; accepted: number; paid: number; revenue_ghs: number }
type WeekEventRow = { week: string; landing_views: number; intake_views: number; referral_clicks: number }
type WeekBriefRow = { week: string; briefs: number; accepted: number; paid: number; revenue_ghs: number }
type MergedSource = {
  source: string
  landingViews: number
  intakeViews: number
  referralClicks: number
  briefs: number
  accepted: number
  paid: number
  revenueGhs: number
}

const BRIEF_METRICS = `
  count(*)::int as briefs,
  count(*) filter (where assigned_to is not null and price_ghs is not null and price_ghs > 0)::int as accepted,
  count(*) filter (where paid_at is not null)::int as paid,
  greatest(coalesce(sum(price_ghs) filter (where paid_at is not null), 0) - coalesce(sum(refund_amount_ghs) filter (where paid_at is not null and refund_status in ('refunded', 'disputed')), 0), 0)::float as revenue_ghs`

const EVENT_COUNTS = `
  count(*) filter (where event = 'page_view' and path = '/')::int as landing_views,
  count(*) filter (where event = 'page_view' and (path = '/intake' or path like '/intake/%'))::int as intake_views,
  count(*) filter (where event = 'referral_click')::int as referral_clicks,
  count(*) filter (where event = 'brief_submitted')::int as submitted_events`

const zeroFunnel: FunnelRow = { landing_views: 0, intake_views: 0, referral_clicks: 0, submitted_events: 0 }

async function safeRows<T>(label: string, run: () => Promise<{ rows: T[] }>): Promise<T[]> {
  try {
    return (await run()).rows
  } catch (error) {
    // Before the §25 G slice the growth_events table does not exist yet;
    // the submission side of the funnel still reports correctly.
    logError(`Growth ${label} query failed`)
    return []
  }
}

export async function GET(request: Request) {
  const allowed = await guard('view_reports')
  if (!allowed.ok) return allowed.response
  const { user } = allowed

  const params = new URL(request.url).searchParams
  const { from, to } = reportRange(params)
  const format = params.get('format') === 'csv' ? 'csv' : 'json'
  const range = `created_at >= $1::date and created_at < ($2::date + interval '1 day')`
  const args = [from, to]

  try {
    const [funnelRows, sourceEvents, sourceBriefs, weekEvents, weekBriefs] = await Promise.all([
      safeRows<FunnelRow>('totals', () => pool.query<FunnelRow>(
        `select ${EVENT_COUNTS} from growth_events where ${range}`, args,
      )),
      safeRows<SourceEventRow>('sources', () => pool.query<SourceEventRow>(
        `select coalesce(nullif(source, ''), 'direct') as key,
          count(*) filter (where event = 'page_view' and path = '/')::int as landing_views,
          count(*) filter (where event = 'page_view' and (path = '/intake' or path like '/intake/%'))::int as intake_views,
          count(*) filter (where event = 'referral_click')::int as referral_clicks
         from growth_events where ${range} group by 1`,
        args,
      )),
      pool.query<SourceBriefRow>(
        `select lower(coalesce(nullif(trim(source), ''), 'direct')) as key, ${BRIEF_METRICS}
         from submissions where ${range} group by 1`,
        args,
      ).then((r) => r.rows),
      safeRows<WeekEventRow>('weeks', () => pool.query<WeekEventRow>(
        `select to_char(date_trunc('week', created_at), 'YYYY-MM-DD') as week,
          count(*) filter (where event = 'page_view' and path = '/')::int as landing_views,
          count(*) filter (where event = 'page_view' and (path = '/intake' or path like '/intake/%'))::int as intake_views,
          count(*) filter (where event = 'referral_click')::int as referral_clicks
         from growth_events where ${range} group by 1`,
        args,
      )),
      pool.query<WeekBriefRow>(
        `select to_char(date_trunc('week', created_at), 'YYYY-MM-DD') as week, ${BRIEF_METRICS}
         from submissions where ${range} group by 1`,
        args,
      ).then((r) => r.rows),
    ])

    const briefTotals = sourceBriefs.reduce(
      (acc, row) => ({
        briefs: acc.briefs + row.briefs,
        accepted: acc.accepted + row.accepted,
        paid: acc.paid + row.paid,
        revenueGhs: acc.revenueGhs + Number(row.revenue_ghs || 0),
      }),
      { briefs: 0, accepted: 0, paid: 0, revenueGhs: 0 },
    )
    const funnel = { ...zeroFunnel, ...(funnelRows[0] || {}) }
    const totals = {
      ...funnel,
      briefs: briefTotals.briefs,
      accepted: briefTotals.accepted,
      paid: briefTotals.paid,
      revenueGhs: briefTotals.revenueGhs,
      landingToIntakePercent: conversionPercent(funnel.intake_views, funnel.landing_views),
      intakeToBriefPercent: conversionPercent(briefTotals.briefs, funnel.intake_views),
      briefToAcceptedPercent: conversionPercent(briefTotals.accepted, briefTotals.briefs),
      acceptedToPaidPercent: conversionPercent(briefTotals.paid, briefTotals.accepted),
    }

    const bySourceMap = new Map<string, MergedSource>()
    for (const row of sourceEvents) {
      bySourceMap.set(row.key, {
        source: row.key,
        landingViews: row.landing_views,
        intakeViews: row.intake_views,
        referralClicks: row.referral_clicks,
        briefs: 0,
        accepted: 0,
        paid: 0,
        revenueGhs: 0,
      })
    }
    for (const row of sourceBriefs) {
      const existing: MergedSource = bySourceMap.get(row.key) || {
        source: row.key, landingViews: 0, intakeViews: 0, referralClicks: 0, briefs: 0, accepted: 0, paid: 0, revenueGhs: 0,
      }
      existing.briefs = row.briefs
      existing.accepted = row.accepted
      existing.paid = row.paid
      existing.revenueGhs = Number(row.revenue_ghs || 0)
      bySourceMap.set(row.key, existing)
    }
    const bySource = [...bySourceMap.values()]
      .map((row) => ({
        ...row,
        intakeToBriefPercent: conversionPercent(Number(row.briefs || 0), Number(row.intakeViews || 0)),
      }))
      .sort((a, b) => Number(b.briefs || 0) - Number(a.briefs || 0) || Number(b.landingViews || 0) - Number(a.landingViews || 0))

    const weekMap = new Map<string, Record<string, unknown>>()
    for (const row of weekEvents) {
      weekMap.set(row.week, {
        week: row.week, landingViews: row.landing_views, intakeViews: row.intake_views,
        referralClicks: row.referral_clicks, briefs: 0, accepted: 0, paid: 0, revenueGhs: 0,
      })
    }
    for (const row of weekBriefs) {
      const existing = weekMap.get(row.week) || {
        week: row.week, landingViews: 0, intakeViews: 0, referralClicks: 0, briefs: 0, accepted: 0, paid: 0, revenueGhs: 0,
      }
      existing.briefs = row.briefs
      existing.accepted = row.accepted
      existing.paid = row.paid
      existing.revenueGhs = Number(row.revenue_ghs || 0)
      weekMap.set(row.week, existing)
    }
    const weeks = [...weekMap.values()].sort((a, b) => String(a.week).localeCompare(String(b.week)))

    if (format === 'csv') {
      const rows: (string | number | null)[][] = [
        ['funnel', 'landing_views', totals.landing_views, totals.landingToIntakePercent, '', '', ''],
        ['funnel', 'intake_views', totals.intake_views, totals.intakeToBriefPercent, '', '', ''],
        ['funnel', 'briefs', totals.briefs, totals.briefToAcceptedPercent, totals.accepted, totals.paid, totals.revenueGhs],
        ...bySource.map((row) => [
          'source', String(row.source), row.landingViews, row.intakeViews, row.briefs,
          row.intakeToBriefPercent, row.revenueGhs,
        ] as (string | number | null)[]),
      ]
      await audit({ actor: user, action: 'report.export', entity: 'report', entityId: 'growth', detail: { from, to, rows: rows.length }, request })
      return csvDownload(`gemini-nexus-growth-${from}-to-${to}.csv`, csvText(
        ['Dimension', 'Stage / source', 'Landing views', 'Intake views / %', 'Briefs', 'Accepted / paid', 'Revenue (GHS)'],
        rows,
      ))
    }

    return NextResponse.json({ from, to, totals, bySource, weeks })
  } catch (error) {
    logError('Growth report failed:')
    return NextResponse.json({ error: 'Could not build the growth report.' }, { status: 500 })
  }
}
