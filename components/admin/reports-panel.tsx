'use client'

import { useCallback, useEffect, useState } from 'react'
import { BarChart3, Download, Loader2, Receipt, TimerReset, TrendingUp } from 'lucide-react'
import { EmptyState, ErrorState, LoadingState, formatGhs, input, label, panel, primaryButton, secondaryButton } from '@/components/admin/ui'

type Report = {
  from: string
  to: string
  summary: {
    revenue_ghs?: number
    tickets_created?: number
    tickets_paid?: number
    conversion_rate?: number
    avg_turnaround_hours?: number
    avg_ticket_value?: number
  }
  weekly: { week: string; revenue_ghs: number; jobs_paid: number }[]
  lanes: { lane: string; revenue_ghs: number; tickets: number }[]
}

function isoDaysAgo(days: number) {
  return new Date(Date.now() - days * 24 * 3_600_000).toISOString().slice(0, 10)
}

export function ReportsPanel() {
  const [from, setFrom] = useState(isoDaysAgo(56))
  const [to, setTo] = useState(isoDaysAgo(0))
  const [report, setReport] = useState<Report | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async (nextFrom = from, nextTo = to) => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch(`/api/admin/reports?from=${nextFrom}&to=${nextTo}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not build the report.')
      setReport(data)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not build the report.')
    } finally {
      setLoading(false)
    }
  }, [from, to])

  useEffect(() => { load() }, [load])

  const maxRevenue = Math.max(1, ...(report?.weekly.map((row) => Number(row.revenue_ghs) || 0) ?? [1]))

  return (
    <div className="mt-6 flex flex-col gap-4">
      <section className={`${panel} p-5`}>
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h2 className="text-base font-bold text-white">Reports</h2>
            <p className="mt-1 text-xs leading-5 text-slate-400">Weekly revenue, quote conversion, and delivery turnaround.</p>
          </div>
          <form className="flex flex-wrap items-end gap-2" onSubmit={(event) => { event.preventDefault(); load() }}>
            <label><span className={label}>From</span><input type="date" value={from} max={to} onChange={(event) => setFrom(event.target.value)} className={`${input} mt-1 w-40`} /></label>
            <label><span className={label}>To</span><input type="date" value={to} min={from} max={isoDaysAgo(0)} onChange={(event) => setTo(event.target.value)} className={`${input} mt-1 w-40`} /></label>
            <button type="submit" className={primaryButton}>Run report</button>
            <a href={`/api/admin/reports?from=${from}&to=${to}&format=csv`} className={secondaryButton}><Download className="size-4" /> CSV</a>
          </form>
        </div>
      </section>

      {loading ? <LoadingState label="Building report…" /> : error ? <ErrorState message={error} onRetry={() => load()} /> : !report ? null : (
        <>
          <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <Metric label="Revenue" value={formatGhs(report.summary.revenue_ghs)} hint={`${report.summary.tickets_paid ?? 0} paid tickets`} icon={<Receipt className="size-4" />} />
            <Metric label="Conversion" value={`${report.summary.conversion_rate ?? 0}%`} hint={`${report.summary.tickets_created ?? 0} tickets created`} icon={<TrendingUp className="size-4" />} />
            <Metric label="Turnaround" value={`${report.summary.avg_turnaround_hours ?? 0}h`} hint="Average from brief to paid" icon={<TimerReset className="size-4" />} />
            <Metric label="Average value" value={formatGhs(report.summary.avg_ticket_value)} hint="Per quoted ticket" icon={<BarChart3 className="size-4" />} />
          </div>

          <section className={`${panel} p-5`}>
            <h3 className="text-sm font-bold text-white">Weekly revenue</h3>
            {report.weekly.length === 0 ? (
              <div className="mt-3"><EmptyState title="No paid tickets in this range" hint="Widen the date range to see earlier weeks." /></div>
            ) : (
              <div className="mt-4 max-w-full overflow-x-auto">
                <table className="w-full min-w-[480px] border-collapse text-left text-sm">
                  <caption className="sr-only">Weekly revenue and paid ticket count</caption>
                  <thead><tr className="border-b border-white/10 text-[10px] uppercase tracking-[.12em] text-slate-500"><th scope="col" className="py-2 pr-4">Week of</th><th scope="col" className="py-2 pr-4">Revenue</th><th scope="col" className="py-2 pr-4">Share</th><th scope="col" className="py-2 text-right">Paid</th></tr></thead>
                  <tbody>
                    {report.weekly.map((row) => (
                      <tr key={row.week} className="border-b border-white/[.06]">
                        <td className="py-2 pr-4 text-slate-300">{new Date(row.week).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</td>
                        <td className="py-2 pr-4 font-semibold text-white">{formatGhs(row.revenue_ghs)}</td>
                        <td className="py-2 pr-4"><span className="block h-2 w-40 overflow-hidden rounded-full bg-white/10"><span className="block h-full bg-cyan-400" style={{ width: `${(Number(row.revenue_ghs) / maxRevenue) * 100}%` }} /></span></td>
                        <td className="py-2 text-right text-slate-300">{row.jobs_paid}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className={`${panel} p-5`}>
            <h3 className="text-sm font-bold text-white">Revenue by lane</h3>
            {report.lanes.length === 0 ? <p className="mt-2 text-xs text-slate-500">No tickets in this range.</p> : (
              <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                {report.lanes.map((lane) => (
                  <li key={lane.lane || 'unspecified'} className="flex items-center justify-between rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs">
                    <span className="capitalize text-slate-200">{lane.lane || 'Unspecified'} <span className="text-slate-500">· {lane.tickets} tickets</span></span>
                    <span className="font-semibold text-white">{formatGhs(lane.revenue_ghs)}</span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </>
      )}
    </div>
  )
}

function Metric({ label: text, value, hint, icon }: { label: string; value: string; hint: string; icon: React.ReactNode }) {
  return (
    <div className={`${panel} p-4`}>
      <span className="flex size-9 items-center justify-center rounded-xl bg-cyan-400/10 text-cyan-300">{icon}</span>
      <p className="mt-3 text-[10px] font-semibold uppercase tracking-[.12em] text-slate-500">{text}</p>
      <p className="mt-1 text-xl font-bold text-white">{value}</p>
      <p className="mt-1 text-[11px] text-slate-400">{hint}</p>
    </div>
  )
}
