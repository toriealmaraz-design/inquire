'use client'

import { useCallback, useEffect, useState } from 'react'
import { Download } from 'lucide-react'
import { EmptyState, ErrorState, LoadingState, formatDate, formatGhs, input, label, panel, secondaryButton } from '@/components/admin/ui'
import { CampaignLinkBuilder } from '@/components/admin/campaign-link-builder'

type Range = { from: string; to: string }
type SourceRow = { key: string; briefs: number; accepted: number; paid: number; revenue_ghs: number }
type SourcesData = { bySource: SourceRow[]; byCampaign: SourceRow[] }
type GrowthTotals = { landing_views: number; intake_views: number; referral_clicks: number; submitted_events: number; briefs: number; accepted: number; paid: number; revenueGhs: number; landingToIntakePercent: number | null; intakeToBriefPercent: number | null; briefToAcceptedPercent: number | null; acceptedToPaidPercent: number | null }
type GrowthSource = { source: string; landingViews: number; intakeViews: number; referralClicks: number; briefs: number; accepted: number; paid: number; revenueGhs: number; intakeToBriefPercent: number | null }
type GrowthWeek = { week: string; landingViews: number; intakeViews: number; referralClicks: number; briefs: number; accepted: number; paid: number; revenueGhs: number }
type GrowthData = { totals: GrowthTotals; bySource: GrowthSource[]; weeks: GrowthWeek[] }
type MonthRow = { month: string; new_clients: number; returning_clients: number }
type ClientRow = { client_code: string; tickets: number; lifetime_value_ghs: number; first_at: string; last_at: string }
type ClientsData = { monthly: MonthRow[]; clients: ClientRow[] }
type MarginTicket = { ticket_id: string; lane: string; specialist: string; price_ghs: number; specialist_fee_ghs: number; commissions_ghs: number; net_margin_ghs: number; created_at: string }
type MarginAgg = { key: string; tickets: number; gross_ghs: number; fees_ghs: number; commissions_ghs: number; net_ghs: number }
type MarginData = { tickets: MarginTicket[]; byLane: MarginAgg[]; bySpecialist: MarginAgg[] }

const isoDaysAgo = (days: number) => new Date(Date.now() - days * 24 * 3_600_000).toISOString().slice(0, 10)
const money = (n: number) => formatGhs(n)
const pct = (v: number | null | undefined) => (v === null || v === undefined ? '—' : `${v.toLocaleString()}%`)

function useReport<T>(path: string, range: Range) {
  const [data, setData] = useState<T | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch(`${path}?from=${range.from}&to=${range.to}`)
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.error || 'Could not load this report.')
      setData(body)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load this report.')
    } finally {
      setLoading(false)
    }
  }, [path, range.from, range.to])
  useEffect(() => { load() }, [load])
  return { data, loading, error, load }
}

const th = 'px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400'
const td = 'px-4 py-3 text-sm text-slate-200'
const tdNum = 'px-4 py-3 text-right text-sm tabular-nums text-slate-200'
const thNum = 'px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wide text-slate-400'

function CsvLink({ href }: { href: string }) {
  return (
    <a href={href} className={`${secondaryButton} !min-h-11`} download>
      <Download className="size-4" /> CSV
    </a>
  )
}

function PanelHead({ title, hint, csvHref }: { title: string; hint: string; csvHref?: string }) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <h3 className="text-base font-bold text-white">{title}</h3>
        <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-400">{hint}</p>
      </div>
      {csvHref && <CsvLink href={csvHref} />}
    </div>
  )
}

function SourcesPanel({ range }: { range: Range }) {
  const { data, loading, error, load } = useReport<SourcesData>('/api/admin/reports/sources', range)
  const maxBriefs = Math.max(1, ...(data?.bySource.map((r) => r.briefs) || [0]))

  return (
    <section className={`${panel} p-5`} aria-label="Briefs by source">
      <PanelHead
        title="Sources"
        hint="Briefs, accepted quotes, paid jobs and revenue by intake source and campaign. “Direct” means no tracking parameters were present."
        csvHref={`/api/admin/reports/sources?format=csv&from=${range.from}&to=${range.to}`}
      />
      {loading ? <LoadingState label="Loading sources…" /> : error ? <ErrorState message={error} onRetry={load} /> : !data || data.bySource.length === 0 ? (
        <EmptyState title="No briefs in this range" hint="Briefs from tracked links will appear here once clients submit them." />
      ) : (
        <>
          <div className="mt-4 flex flex-col gap-3" aria-hidden="true">
            {data.bySource.map((row) => (
              <div key={row.key}>
                <div className="flex items-baseline justify-between gap-3">
                  <span className="text-sm font-medium text-slate-200">{row.key}</span>
                  <span className="shrink-0 text-xs tabular-nums text-slate-400">{row.briefs} briefs · {money(row.revenue_ghs)}</span>
                </div>
                <div className="mt-1 h-3 overflow-hidden rounded-full bg-white/10">
                  <div className="h-full rounded-full bg-[var(--c3)]" style={{ width: `${Math.round((row.briefs / maxBriefs) * 100)}%` }} />
                </div>
              </div>
            ))}
          </div>
          <p className="sr-only">
            Briefs by source: {data.bySource.map((r) => `${r.key} ${r.briefs}`).join(', ')}.
          </p>

          <div className="mt-5 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left">
              <caption className="sr-only">Briefs, quotes accepted, paid jobs and revenue per source</caption>
              <thead><tr className="border-b border-white/10">
                <th scope="col" className={th}>Source</th><th scope="col" className={thNum}>Briefs</th>
                <th scope="col" className={thNum}>Quotes accepted</th><th scope="col" className={thNum}>Paid jobs</th><th scope="col" className={thNum}>Revenue</th>
              </tr></thead>
              <tbody>
                {data.bySource.map((row) => (
                  <tr key={row.key} className="border-b border-white/[.06]">
                    <td className={td}>{row.key}</td><td className={tdNum}>{row.briefs}</td>
                    <td className={tdNum}>{row.accepted}</td><td className={tdNum}>{row.paid}</td>
                    <td className={tdNum}>{money(row.revenue_ghs)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {data.byCampaign.length > 0 && (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left">
                <caption className="sr-only">Briefs, quotes accepted, paid jobs and revenue per campaign</caption>
                <thead><tr className="border-b border-white/10">
                  <th scope="col" className={th}>Campaign</th><th scope="col" className={thNum}>Briefs</th>
                  <th scope="col" className={thNum}>Quotes accepted</th><th scope="col" className={thNum}>Paid jobs</th><th scope="col" className={thNum}>Revenue</th>
                </tr></thead>
                <tbody>
                  {data.byCampaign.map((row) => (
                    <tr key={row.key} className="border-b border-white/[.06]">
                      <td className={td}>{row.key}</td><td className={tdNum}>{row.briefs}</td>
                      <td className={tdNum}>{row.accepted}</td><td className={tdNum}>{row.paid}</td>
                      <td className={tdNum}>{money(row.revenue_ghs)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}
    </section>
  )
}

function GrowthPanel({ range }: { range: Range }) {
  const { data, loading, error, load } = useReport<GrowthData>('/api/admin/reports/growth', range)
  const t = data?.totals
  const kpis: { label: string; value: string; hint: string }[] = t ? [
    { label: 'Landing views', value: String(t.landing_views), hint: `${pct(t.landingToIntakePercent)} reached intake` },
    { label: 'Intake views', value: String(t.intake_views), hint: `${pct(t.intakeToBriefPercent)} submitted a brief` },
    { label: 'Briefs submitted', value: String(t.briefs), hint: `${pct(t.briefToAcceptedPercent)} became accepted quotes` },
    { label: 'Paid jobs', value: String(t.paid), hint: `${money(t.revenueGhs)} revenue · ${pct(t.acceptedToPaidPercent)} of accepted` },
  ] : []

  return (
    <section className={`${panel} p-5`} aria-label="Growth funnel">
      <PanelHead
        title="Growth funnel"
        hint="First-party page views through to paid revenue, by week and source. Referral clicks from agent links are counted separately; no personal data is stored in these events."
        csvHref={`/api/admin/reports/growth?format=csv&from=${range.from}&to=${range.to}`}
      />
      {loading ? <LoadingState label="Loading growth funnel…" /> : error ? <ErrorState message={error} onRetry={load} /> : !t || (t.landing_views === 0 && t.intake_views === 0 && t.briefs === 0) ? (
        <EmptyState title="No funnel activity in this range" hint="Views and briefs from tracked links will appear here once the growth tracker is running." />
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
            {kpis.map((kpi) => (
              <div key={kpi.label} className="rounded-2xl border border-white/10 bg-white/[0.04] p-4">
                <p className="text-[11px] font-semibold text-slate-400">{kpi.label}</p>
                <p className="mt-1 text-2xl font-bold tabular-nums text-white">{kpi.value}</p>
                <p className="mt-1 text-xs leading-5 text-slate-400">{kpi.hint}</p>
              </div>
            ))}
          </div>

          {data?.bySource.length ? (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[760px] border-collapse text-left">
                <caption className="sr-only">Growth funnel by source</caption>
                <thead><tr className="border-b border-white/10">
                  <th scope="col" className={th}>Source</th><th scope="col" className={thNum}>Landing views</th>
                  <th scope="col" className={thNum}>Intake views</th><th scope="col" className={thNum}>Briefs</th>
                  <th scope="col" className={thNum}>Intake to brief</th><th scope="col" className={thNum}>Quotes accepted</th>
                  <th scope="col" className={thNum}>Paid</th><th scope="col" className={thNum}>Revenue</th>
                </tr></thead>
                <tbody>
                  {data.bySource.map((row) => (
                    <tr key={row.source} className="border-b border-white/[.06]">
                      <td className={td}>{row.source}{row.referralClicks > 0 ? ` · ${row.referralClicks} referral clicks` : ''}</td>
                      <td className={tdNum}>{row.landingViews}</td>
                      <td className={tdNum}>{row.intakeViews}</td>
                      <td className={tdNum}>{row.briefs}</td>
                      <td className={tdNum}>{pct(row.intakeToBriefPercent)}</td>
                      <td className={tdNum}>{row.accepted}</td>
                      <td className={tdNum}>{row.paid}</td>
                      <td className={tdNum}>{money(row.revenueGhs)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}

          {data?.weeks.length ? (
            <div className="mt-5 overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left">
                <caption className="sr-only">Growth funnel by week</caption>
                <thead><tr className="border-b border-white/10">
                  <th scope="col" className={th}>Week starting</th><th scope="col" className={thNum}>Landing views</th>
                  <th scope="col" className={thNum}>Intake views</th><th scope="col" className={thNum}>Briefs</th>
                  <th scope="col" className={thNum}>Paid</th><th scope="col" className={thNum}>Revenue</th>
                </tr></thead>
                <tbody>
                  {data.weeks.map((row) => (
                    <tr key={row.week} className="border-b border-white/[.06]">
                      <td className={td}>{formatDate(row.week)}</td>
                      <td className={tdNum}>{row.landingViews}</td>
                      <td className={tdNum}>{row.intakeViews}</td>
                      <td className={tdNum}>{row.briefs}</td>
                      <td className={tdNum}>{row.paid}</td>
                      <td className={tdNum}>{money(row.revenueGhs)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </>
      )}
    </section>
  )
}

function RepeatClientsPanel({ range }: { range: Range }) {
  const { data, loading, error, load } = useReport<ClientsData>('/api/admin/reports/clients-insight', range)
  const maxMonth = Math.max(1, ...(data?.monthly.flatMap((m) => [m.new_clients, m.returning_clients]) || [0]))

  return (
    <section className={`${panel} p-5`} aria-label="Repeat clients and lifetime value">
      <PanelHead
        title="Repeat clients"
        hint="New vs returning clients each month (first-ever brief decides), and each client's lifetime paid value. Clients are shown by anonymized code."
        csvHref={`/api/admin/reports/clients-insight?format=csv&from=${range.from}&to=${range.to}`}
      />
      {loading ? <LoadingState label="Loading client insight…" /> : error ? <ErrorState message={error} onRetry={load} /> : !data || (data.monthly.length === 0 && data.clients.length === 0) ? (
        <EmptyState title="No client activity in this range" hint="Clients with a contact on their briefs will appear here." />
      ) : (
        <>
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse text-left">
              <caption className="sr-only">New and returning clients per month</caption>
              <thead><tr className="border-b border-white/10">
                <th scope="col" className={th}>Month</th><th scope="col" className={thNum}>New clients</th><th scope="col" className={thNum}>Returning clients</th>
              </tr></thead>
              <tbody>
                {data.monthly.map((row) => (
                  <tr key={row.month} className="border-b border-white/[.06] align-top">
                    <td className={td}>{row.month}</td>
                    <td className={tdNum}>
                      <span className="tabular-nums">{row.new_clients}</span>
                      <span className="mt-1 block h-2 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                        <span className="block h-full bg-[var(--c3)]" style={{ width: `${Math.round((row.new_clients / maxMonth) * 100)}%` }} />
                      </span>
                    </td>
                    <td className={tdNum}>
                      <span className="tabular-nums">{row.returning_clients}</span>
                      <span className="mt-1 block h-2 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
                        <span className="block h-full bg-slate-400" style={{ width: `${Math.round((row.returning_clients / maxMonth) * 100)}%` }} />
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <h4 className="mt-5 text-sm font-bold text-white">Highest lifetime value</h4>
          <div className="mt-2 overflow-x-auto">
            <table className="w-full min-w-[640px] border-collapse text-left">
              <caption className="sr-only">Client lifetime value by anonymized client code</caption>
              <thead><tr className="border-b border-white/10">
                <th scope="col" className={th}>Client</th><th scope="col" className={thNum}>Tickets</th>
                <th scope="col" className={thNum}>Lifetime value</th><th scope="col" className={th}>First ticket</th><th scope="col" className={th}>Last ticket</th>
              </tr></thead>
              <tbody>
                {data.clients.map((row) => (
                  <tr key={row.client_code} className="border-b border-white/[.06]">
                    <td className={td}>{row.client_code}</td><td className={tdNum}>{row.tickets}</td>
                    <td className={tdNum}>{money(row.lifetime_value_ghs)}</td>
                    <td className={td}>{formatDate(row.first_at)}</td><td className={td}>{formatDate(row.last_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}

function MarginTable({ title, rows, firstHeader }: { title: string; rows: MarginAgg[]; firstHeader: string }) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] border-collapse text-left">
        <caption className="sr-only">{title}</caption>
        <thead><tr className="border-b border-white/10">
          <th scope="col" className={th}>{firstHeader}</th><th scope="col" className={thNum}>Tickets</th>
          <th scope="col" className={thNum}>Gross</th><th scope="col" className={thNum}>Specialist payouts</th>
          <th scope="col" className={thNum}>Commissions</th><th scope="col" className={thNum}>Net margin</th>
        </tr></thead>
        <tbody>
          {rows.map((row) => (
            <tr key={row.key} className="border-b border-white/[.06]">
              <td className={td}>{row.key}</td><td className={tdNum}>{row.tickets}</td>
              <td className={tdNum}>{money(row.gross_ghs)}</td><td className={tdNum}>{money(row.fees_ghs)}</td>
              <td className={tdNum}>{money(row.commissions_ghs)}</td>
              <td className={`${tdNum} ${row.net_ghs < 0 ? '!text-rose-300' : '!text-emerald-300'}`}>{money(row.net_ghs)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

function MarginPanel({ range }: { range: Range }) {
  const { data, loading, error, load } = useReport<MarginData>('/api/admin/reports/margin', range)

  return (
    <section className={`${panel} p-5`} aria-label="Margin per ticket, lane and specialist">
      <PanelHead
        title="Margin per ticket"
        hint="Net margin = price − specialist payout − commissions. Record the payout on a ticket from its drawer (“Specialist payout”)."
        csvHref={`/api/admin/reports/margin?format=csv&from=${range.from}&to=${range.to}`}
      />
      {loading ? <LoadingState label="Loading margins…" /> : error ? <ErrorState message={error} onRetry={load} /> : !data || data.tickets.length === 0 ? (
        <EmptyState title="No priced tickets in this range" hint="Tickets with a quote price will show their margin here." />
      ) : (
        <>
          <h4 className="mt-5 text-sm font-bold text-white">By lane</h4>
          <div className="mt-2"><MarginTable title="Net margin by lane" firstHeader="Lane" rows={data.byLane} /></div>
          <h4 className="mt-5 text-sm font-bold text-white">By specialist</h4>
          <div className="mt-2"><MarginTable title="Net margin by specialist" firstHeader="Specialist" rows={data.bySpecialist} /></div>

          <h4 className="mt-5 text-sm font-bold text-white">Per ticket (latest 200)</h4>
          <div className="mt-2 max-h-96 overflow-auto">
            <table className="w-full min-w-[720px] border-collapse text-left">
              <caption className="sr-only">Net margin per ticket</caption>
              <thead className="sticky top-0 bg-[#0A3D4E]"><tr className="border-b border-white/10">
                <th scope="col" className={th}>Ticket</th><th scope="col" className={th}>Lane</th><th scope="col" className={th}>Specialist</th>
                <th scope="col" className={thNum}>Price</th><th scope="col" className={thNum}>Payout</th><th scope="col" className={thNum}>Net margin</th>
              </tr></thead>
              <tbody>
                {data.tickets.map((row) => (
                  <tr key={row.ticket_id} className="border-b border-white/[.06]">
                    <td className={td}>{row.ticket_id}</td><td className={td}>{row.lane}</td><td className={td}>{row.specialist}</td>
                    <td className={tdNum}>{money(row.price_ghs)}</td><td className={tdNum}>{money(row.specialist_fee_ghs)}</td>
                    <td className={`${tdNum} ${row.net_margin_ghs < 0 ? '!text-rose-300' : '!text-emerald-300'}`}>{money(row.net_margin_ghs)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </section>
  )
}

export function InsightsPanels() {
  const [draftFrom, setDraftFrom] = useState(isoDaysAgo(56))
  const [draftTo, setDraftTo] = useState(isoDaysAgo(0))
  const [range, setRange] = useState<Range>({ from: draftFrom, to: draftTo })
  const [savedRanges, setSavedRanges] = useState<{ id: number; name: string; query: { from?: string; to?: string } }[]>([])
  const [rangeName, setRangeName] = useState('')
  const [rangeNotice, setRangeNotice] = useState('')

  const loadSavedRanges = useCallback(async () => {
    try {
      const response = await fetch('/api/admin/filters?scope=reports')
      const data = response.ok ? await response.json().catch(() => []) : []
      setSavedRanges(Array.isArray(data) ? data : [])
    } catch {}
  }, [])

  useEffect(() => { loadSavedRanges() }, [loadSavedRanges])

  const saveRange = async () => {
    if (!rangeName.trim()) { setRangeNotice('Name the view first.'); return }
    try {
      const response = await fetch('/api/admin/filters', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: rangeName.trim(), scope: 'reports', query: { from: draftFrom, to: draftTo } }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not save the view.')
      setRangeName('')
      setRangeNotice('View saved.')
      loadSavedRanges()
    } catch (caught) {
      setRangeNotice(caught instanceof Error ? caught.message : 'Could not save the view.')
    }
  }

  return (
    <div className="mt-4 flex flex-col gap-4">
      <section className={`${panel} p-5`} aria-label="Business insight date range">
        <h3 className="text-base font-bold text-white">Business insight</h3>
        <p className="mt-1 text-xs leading-5 text-slate-400">Sources, repeat clients and margin for the selected range.</p>
        <div className="mt-4 grid gap-2 sm:grid-cols-3">
          <label><span className={label}>From</span><input type="date" value={draftFrom} onChange={(e) => setDraftFrom(e.target.value)} className={`${input} mt-1`} /></label>
          <label><span className={label}>To</span><input type="date" value={draftTo} onChange={(e) => setDraftTo(e.target.value)} className={`${input} mt-1`} /></label>
          <div className="flex items-end">
            <button type="button" onClick={() => setRange({ from: draftFrom, to: draftTo })} className={secondaryButton}>Apply dates</button>
          </div>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="sr-only" htmlFor="reports-saved-view">Saved views</label>
          <select
            id="reports-saved-view"
            defaultValue=""
            onChange={(event) => {
              const view = savedRanges.find((v) => String(v.id) === event.target.value)
              if (view?.query.from && view?.query.to) {
                setDraftFrom(view.query.from)
                setDraftTo(view.query.to)
                setRange({ from: view.query.from, to: view.query.to })
              }
            }}
            className={`${input} !w-52`}
          >
            <option value="">Saved views…</option>
            {savedRanges.map((view) => <option key={view.id} value={view.id}>{view.name}</option>)}
          </select>
          <input value={rangeName} onChange={(e) => setRangeName(e.target.value)} placeholder="View name" aria-label="Saved view name" className={`${input} !w-44`} />
          <button type="button" onClick={saveRange} className={secondaryButton}>Save view</button>
          {rangeNotice && <span role="status" className="text-xs text-cyan-200">{rangeNotice}</span>}
        </div>
      </section>
      <CampaignLinkBuilder />
      <GrowthPanel range={range} />
      <SourcesPanel range={range} />
      <RepeatClientsPanel range={range} />
      <MarginPanel range={range} />
    </div>
  )
}
