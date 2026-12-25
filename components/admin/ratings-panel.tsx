'use client'

import { useCallback, useEffect, useState } from 'react'
import { Star } from 'lucide-react'
import { EmptyState, ErrorState, LoadingState, formatDate, panel } from '@/components/admin/ui'

type RatingsData = {
  overall: { ratings: number; average: number }
  bySpecialist: { specialist: string; ratings: number; average: number }[]
  byLane: { lane: string; ratings: number; average: number }[]
  recent: { ticket_id: string; rating: number; comment: string | null; created_at: string }[]
}

const th = 'px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400'
const thNum = 'px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wide text-slate-400'
const td = 'px-4 py-3 text-sm text-slate-200'
const tdNum = 'px-4 py-3 text-right text-sm tabular-nums text-slate-200'

function Stars({ value }: { value: number }) {
  return (
    <span className="inline-flex items-center gap-0.5" aria-label={`${value} out of 5 stars`}>
      {[1, 2, 3, 4, 5].map((n) => (
        <Star key={n} aria-hidden="true" className={`size-3.5 ${n <= Math.round(value) ? 'fill-amber-300 text-amber-300' : 'text-slate-600'}`} />
      ))}
    </span>
  )
}

export function RatingsPanel() {
  const [data, setData] = useState<RatingsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/admin/reports/ratings')
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.error || 'Could not load ratings.')
      setData(body)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load ratings.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  return (
    <section className={`${panel} p-5`} aria-label="Client satisfaction ratings">
      <h3 className="text-base font-bold text-white">Client satisfaction</h3>
      <p className="mt-1 text-xs leading-5 text-slate-400">Post-delivery 1–5 ratings from the ticket tracking page, averaged per specialist and per lane.</p>

      {loading ? <LoadingState label="Loading ratings…" /> : error ? <ErrorState message={error} onRetry={load} /> : !data || data.overall.ratings === 0 ? (
        <EmptyState title="No ratings yet" hint="Clients can rate a ticket from its tracking page once it is delivered." icon={<Star className="size-5" />} />
      ) : (
        <>
          <div className="mt-4 flex flex-wrap items-center gap-3 rounded-2xl border border-white/10 bg-white/[0.03] px-4 py-3">
            <Stars value={Number(data.overall.average)} />
            <span className="text-sm text-slate-200">
              <strong className="text-white">{Number(data.overall.average).toFixed(2)}</strong> average from {data.overall.ratings} rating{data.overall.ratings === 1 ? '' : 's'}
            </span>
          </div>

          <div className="mt-4 grid gap-4 xl:grid-cols-2">
            <div className="overflow-x-auto">
              <h4 className="text-sm font-bold text-white">Per specialist</h4>
              <table className="mt-2 w-full min-w-[360px] border-collapse text-left">
                <caption className="sr-only">Average rating per specialist</caption>
                <thead><tr className="border-b border-white/10">
                  <th scope="col" className={th}>Specialist</th><th scope="col" className={thNum}>Ratings</th><th scope="col" className={thNum}>Average</th>
                </tr></thead>
                <tbody>
                  {data.bySpecialist.map((row) => (
                    <tr key={row.specialist} className="border-b border-white/[.06]">
                      <td className={td}>{row.specialist}</td><td className={tdNum}>{row.ratings}</td>
                      <td className={tdNum}><span className="inline-flex items-center justify-end gap-2">{Number(row.average).toFixed(2)} <Stars value={Number(row.average)} /></span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <div className="overflow-x-auto">
              <h4 className="text-sm font-bold text-white">Per lane</h4>
              <table className="mt-2 w-full min-w-[360px] border-collapse text-left">
                <caption className="sr-only">Average rating per lane</caption>
                <thead><tr className="border-b border-white/10">
                  <th scope="col" className={th}>Lane</th><th scope="col" className={thNum}>Ratings</th><th scope="col" className={thNum}>Average</th>
                </tr></thead>
                <tbody>
                  {data.byLane.map((row) => (
                    <tr key={row.lane} className="border-b border-white/[.06]">
                      <td className={td}>{row.lane}</td><td className={tdNum}>{row.ratings}</td>
                      <td className={tdNum}><span className="inline-flex items-center justify-end gap-2">{Number(row.average).toFixed(2)} <Stars value={Number(row.average)} /></span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {data.recent.length > 0 && (
            <div className="mt-5">
              <h4 className="text-sm font-bold text-white">Latest comments</h4>
              <ul className="mt-2 divide-y divide-white/[.06]">
                {data.recent.map((row, i) => (
                  <li key={`${row.ticket_id}-${i}`} className="flex flex-wrap items-baseline gap-x-3 gap-y-1 py-2.5 text-sm">
                    <span className="font-mono text-[11px] font-bold text-cyan-200">{row.ticket_id}</span>
                    <Stars value={row.rating} />
                    <span className="min-w-0 flex-1 text-slate-200">“{row.comment}”</span>
                    <span className="text-[11px] text-slate-500">{formatDate(row.created_at)}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </>
      )}
    </section>
  )
}
