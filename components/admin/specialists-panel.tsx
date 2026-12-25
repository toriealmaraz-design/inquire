'use client'

import { useEffect, useState } from 'react'
import { AlertTriangle, Gauge, Star, UserCheck } from 'lucide-react'
import { EmptyState, ErrorState, LoadingState, formatGhs, panel } from '@/components/admin/ui'

type Specialist = {
  id: number
  name: string
  email: string
  avatar: string | null
  active_tickets: number
  completed_tickets: number
  on_time_tickets: number
  on_time_rate: number
  revenue_ghs: string
  overdue_tickets: number
}

export function SpecialistsPanel() {
  const [rows, setRows] = useState<Specialist[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = () => {
    setLoading(true)
    setError('')
    fetch('/api/admin/specialists')
      .then(async (response) => {
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data.error || 'Could not load specialists.')
        setRows(Array.isArray(data.rows) ? data.rows : [])
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : 'Could not load specialists.'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

  const totalActive = rows.reduce((sum, row) => sum + Number(row.active_tickets || 0), 0)
  const averageRate = rows.length ? rows.reduce((sum, row) => sum + Number(row.on_time_rate || 0), 0) / rows.length : 0

  return (
    <div className="mt-6 flex flex-col gap-4">
      <section className={`${panel} p-5`}>
        <h2 className="text-base font-bold text-white">Specialists</h2>
        <p className="mt-1 text-xs leading-5 text-slate-400">Live workload, delivery volume, and on-time performance per person.</p>
        <div className="mt-4 grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"><p className="text-[10px] uppercase tracking-[.12em] text-slate-500">Active specialists</p><p className="mt-1 text-2xl font-bold text-white">{rows.length}</p></div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"><p className="text-[10px] uppercase tracking-[.12em] text-slate-500">Active tickets</p><p className="mt-1 text-2xl font-bold text-white">{totalActive}</p></div>
          <div className="rounded-2xl border border-white/10 bg-white/[0.03] p-4"><p className="text-[10px] uppercase tracking-[.12em] text-slate-500">Average on-time</p><p className="mt-1 text-2xl font-bold text-white">{averageRate.toFixed(1)}%</p></div>
        </div>
      </section>

      {loading ? <LoadingState label="Loading specialist workload…" /> : error ? <ErrorState message={error} onRetry={load} /> : rows.length === 0 ? (
        <EmptyState title="No specialists yet" hint="Approve a field specialist account to see their workload here." icon={<UserCheck className="size-5" />} />
      ) : (
        <section className={`${panel} overflow-hidden`}>
          <div className="max-w-full overflow-x-auto">
            <table className="w-full min-w-[820px] border-collapse text-left text-sm">
              <caption className="sr-only">Specialist workload and on-time delivery</caption>
              <thead>
                <tr className="border-b border-white/10 text-[10px] uppercase tracking-[.12em] text-slate-500">
                  <th scope="col" className="px-4 py-3">Specialist</th>
                  <th scope="col" className="px-4 py-3">Active</th>
                  <th scope="col" className="px-4 py-3">Overdue</th>
                  <th scope="col" className="px-4 py-3">Completed</th>
                  <th scope="col" className="px-4 py-3">On-time rate</th>
                  <th scope="col" className="px-4 py-3">Delivered value</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const rate = Number(row.on_time_rate || 0)
                  return (
                    <tr key={row.id} className="border-b border-white/[.06] hover:bg-white/[.035]">
                      <td className="px-4 py-3">
                        <span className="block font-semibold text-white">{row.name}</span>
                        <span className="block text-[11px] text-slate-500">{row.email}</span>
                      </td>
                      <td className="px-4 py-3"><span className="inline-flex items-center gap-1 text-slate-200"><Gauge className="size-3.5 text-cyan-300" /> {row.active_tickets}</span></td>
                      <td className="px-4 py-3">{Number(row.overdue_tickets) > 0 ? <span className="inline-flex items-center gap-1 text-rose-300"><AlertTriangle className="size-3.5" /> {row.overdue_tickets}</span> : <span className="text-slate-500">0</span>}</td>
                      <td className="px-4 py-3 text-slate-200">{row.completed_tickets}</td>
                      <td className="px-4 py-3">
                        <span className="flex items-center gap-2">
                          <span className={`text-xs font-bold ${rate >= 90 ? 'text-emerald-300' : rate >= 70 ? 'text-amber-200' : 'text-rose-300'}`}>{rate.toFixed(1)}%</span>
                          <span className="h-1.5 w-20 overflow-hidden rounded-full bg-white/10"><span className={`block h-full ${rate >= 90 ? 'bg-emerald-400' : rate >= 70 ? 'bg-amber-300' : 'bg-rose-400'}`} style={{ width: `${Math.min(100, Math.max(0, rate))}%` }} /></span>
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-white">{formatGhs(row.revenue_ghs)}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
          <p className="border-t border-white/10 px-4 py-3 text-xs text-slate-400"><Star className="mr-1 inline size-3.5 text-amber-300" /> On-time is measured against each ticket’s due date.</p>
        </section>
      )}
    </div>
  )
}
