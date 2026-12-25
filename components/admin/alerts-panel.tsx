'use client'

import { useEffect, useState } from 'react'
import { AlertTriangle, CalendarClock, CheckCircle2, Clock, Flame } from 'lucide-react'
import { EmptyState, ErrorState, LoadingState, relativeHours } from '@/components/admin/ui'

type AlertRow = {
  id: number
  ticket_id: string
  title: string | null
  service_type: string
  status: string | null
  assignee_name: string | null
  hours_left: number | null
  level: 'overdue' | 'critical' | 'warning' | 'ok'
}

export function AlertsPanel({ onOpenTicket }: { onOpenTicket?: (id: number) => void }) {
  const [data, setData] = useState<{ overdue: AlertRow[]; critical: AlertRow[]; warning: AlertRow[] } | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = () => {
    setLoading(true)
    setError('')
    fetch('/api/admin/alerts')
      .then(async (response) => {
        const body = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(body.error || 'Could not load deadline alerts.')
        setData(body)
      })
      .catch((caught) => setError(caught instanceof Error ? caught.message : 'Could not load deadline alerts.'))
      .finally(() => setLoading(false))
  }

  useEffect(load, [])

  const groups = [
    { key: 'overdue', title: 'Overdue', rows: data?.overdue ?? [], icon: Flame, tone: 'border-rose-400/25 bg-rose-500/10 text-rose-200' },
    { key: 'critical', title: 'Due within 6 hours', rows: data?.critical ?? [], icon: AlertTriangle, tone: 'border-amber-300/25 bg-amber-300/10 text-amber-200' },
    { key: 'warning', title: 'Due within 24 hours', rows: data?.warning ?? [], icon: Clock, tone: 'border-cyan-300/25 bg-cyan-300/10 text-cyan-200' },
  ]
  const total = groups.reduce((sum, group) => sum + group.rows.length, 0)

  return (
    <section className="mt-5 rounded-3xl border border-white/10 bg-white/[0.045] p-5 shadow-2xl shadow-black/20 backdrop-blur-xl" aria-label="Deadline alerts">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="flex items-center gap-2 text-base font-bold text-white"><CalendarClock className="size-4 text-amber-300" /> Deadline alerts</h2>
          <p className="mt-1 text-xs text-slate-400">Warnings 24 hours and 6 hours before a ticket is due.</p>
        </div>
        <span className={`rounded-full px-3 py-1 text-[11px] font-bold ${total > 0 ? 'bg-amber-300/15 text-amber-200' : 'bg-emerald-300/15 text-emerald-200'}`}>{total > 0 ? `${total} need attention` : 'All clear'}</span>
      </div>

      {loading ? <div className="mt-4"><LoadingState label="Checking deadlines…" /></div> : error ? <div className="mt-4"><ErrorState message={error} onRetry={load} /></div> : total === 0 ? (
        <div className="mt-4"><EmptyState title="Nothing due in the next 24 hours" hint="Alerts refresh when this page loads." icon={<CheckCircle2 className="size-5" />} /></div>
      ) : (
        <div className="mt-4 grid gap-3 lg:grid-cols-3">
          {groups.map((group) => {
            const Icon = group.icon
            return (
              <div key={group.key} className={`rounded-2xl border p-3 ${group.rows.length ? group.tone : 'border-white/10 bg-white/[0.02] text-slate-400'}`}>
                <p className="flex items-center gap-2 text-xs font-bold"><Icon className="size-3.5" /> {group.title} <span className="ml-auto">{group.rows.length}</span></p>
                <ul className="mt-2 space-y-1">
                  {group.rows.length === 0 && <li className="text-[11px] text-slate-500">None.</li>}
                  {group.rows.slice(0, 6).map((row) => (
                    <li key={row.id}>
                      <button type="button" onClick={() => onOpenTicket?.(row.id)} className="w-full rounded-lg px-2 py-1 text-left text-[11px] transition hover:bg-black/20 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-[#00F0FF]">
                        <span className="block truncate font-mono font-semibold">{row.ticket_id}</span>
                        <span className="block truncate opacity-80">{row.title || row.service_type} · {relativeHours(row.hours_left)}{row.assignee_name ? ` · ${row.assignee_name}` : ''}</span>
                      </button>
                    </li>
                  ))}
                  {group.rows.length > 6 && <li className="px-2 text-[10px] opacity-70">+{group.rows.length - 6} more</li>}
                </ul>
              </div>
            )
          })}
        </div>
      )}
    </section>
  )
}
