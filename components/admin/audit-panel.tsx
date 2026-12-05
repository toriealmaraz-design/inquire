'use client'

import { useCallback, useEffect, useState } from 'react'
import { ScrollText, Search } from 'lucide-react'
import { EmptyState, ErrorState, LoadingState, formatDate, input, label, panel, secondaryButton } from '@/components/admin/ui'

type AuditRow = {
  id: number
  actor_email: string | null
  actor_role: string | null
  action: string
  entity: string | null
  entity_id: string | null
  detail: unknown
  ip: string | null
  user_agent: string | null
  created_at: string
}

export function AuditPanel() {
  const [rows, setRows] = useState<AuditRow[]>([])
  const [total, setTotal] = useState(0)
  const [action, setAction] = useState('')
  const [actor, setActor] = useState('')
  const [from, setFrom] = useState('')
  const [to, setTo] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    const params = new URLSearchParams()
    if (action) params.set('action', action)
    if (actor) params.set('actor', actor)
    if (from) params.set('from', from)
    if (to) params.set('to', to)
    params.set('limit', '100')
    try {
      const response = await fetch(`/api/admin/audit?${params.toString()}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not load the audit log.')
      setRows(Array.isArray(data.rows) ? data.rows : [])
      setTotal(Number(data.total ?? 0))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load the audit log.')
    } finally {
      setLoading(false)
    }
  }, [action, actor, from, to])

  useEffect(() => { load() }, [load])

  return (
    <div className="mt-6 flex flex-col gap-4">
      <section className={`${panel} p-5`}>
        <h2 className="text-base font-bold text-white">Audit log</h2>
        <p className="mt-1 text-xs leading-5 text-slate-400">Who did what, when, and from which IP. This trail is append-only.</p>
        <form className="mt-4 grid gap-2 sm:grid-cols-2 xl:grid-cols-5" onSubmit={(event) => { event.preventDefault(); load() }}>
          <label><span className={label}>Action</span><span className="relative mt-1 block"><Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" /><input value={action} onChange={(event) => setAction(event.target.value)} placeholder="ticket.update" className={`${input} pl-9`} /></span></label>
          <label><span className={label}>Actor</span><input value={actor} onChange={(event) => setActor(event.target.value)} placeholder="email or role" className={`${input} mt-1`} /></label>
          <label><span className={label}>From</span><input type="date" value={from} onChange={(event) => setFrom(event.target.value)} className={`${input} mt-1`} /></label>
          <label><span className={label}>To</span><input type="date" value={to} onChange={(event) => setTo(event.target.value)} className={`${input} mt-1`} /></label>
          <div className="flex items-end gap-2"><button type="submit" className={secondaryButton}>Filter</button></div>
        </form>
      </section>

      {loading ? <LoadingState label="Loading audit log…" /> : error ? <ErrorState message={error} onRetry={load} /> : rows.length === 0 ? (
        <EmptyState title="No audit entries match" hint="Sensitive actions appear here as staff use the console." icon={<ScrollText className="size-5" />} />
      ) : (
        <section className={`${panel} overflow-hidden`}>
          <div className="max-w-full overflow-x-auto">
            <table className="w-full min-w-[920px] border-collapse text-left text-sm">
              <caption className="sr-only">Audit log entries</caption>
              <thead>
                <tr className="border-b border-white/10 text-[10px] uppercase tracking-[.12em] text-slate-500">
                  <th scope="col" className="px-4 py-3">When</th>
                  <th scope="col" className="px-4 py-3">Actor</th>
                  <th scope="col" className="px-4 py-3">Action</th>
                  <th scope="col" className="px-4 py-3">Entity</th>
                  <th scope="col" className="px-4 py-3">Detail</th>
                  <th scope="col" className="px-4 py-3">IP</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id} className="border-b border-white/[.06] align-top hover:bg-white/[.035]">
                    <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-400">{formatDate(row.created_at)}</td>
                    <td className="px-4 py-3"><span className="block text-xs text-slate-200">{row.actor_email || 'System'}</span><span className="block text-[10px] text-slate-500">{row.actor_role || 'unknown'}</span></td>
                    <td className="px-4 py-3"><span className="rounded-full border border-cyan-300/20 bg-cyan-300/5 px-2 py-0.5 font-mono text-[10px] text-cyan-200">{row.action}</span></td>
                    <td className="px-4 py-3 text-xs text-slate-300">{row.entity || '—'}{row.entity_id ? <span className="block font-mono text-[10px] text-slate-500">#{row.entity_id}</span> : null}</td>
                    <td className="max-w-[28ch] px-4 py-3 text-[11px] leading-5 text-slate-400"><span className="line-clamp-3 break-words">{row.detail ? JSON.stringify(row.detail) : '—'}</span></td>
                    <td className="px-4 py-3 font-mono text-[10px] text-slate-500">{row.ip || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="border-t border-white/10 px-4 py-3 text-xs text-slate-400">Showing {rows.length} of {total} entries.</p>
        </section>
      )}
    </div>
  )
}
