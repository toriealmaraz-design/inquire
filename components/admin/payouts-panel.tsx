'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, Download } from 'lucide-react'
import { EmptyState, ErrorState, LoadingState, formatGhs, input, label, panel, primaryButton, secondaryButton } from '@/components/admin/ui'
import { newIdempotencyKey } from '@/lib/idempotency-key'

type PayoutRow = { specialist_id: number; specialist: string; tickets: number; total_fee: number; ticket_ids: number[] }
type PayoutsData = { weekStart: string; weekEnd: string; rows: PayoutRow[]; allTime: PayoutRow[]; totalFee: number }

export function SpecialistPayoutsPanel() {
  const [week, setWeek] = useState(() => new Date().toISOString().slice(0, 10))
  const [reference, setReference] = useState('')
  const [data, setData] = useState<PayoutsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)
  const payoutKeysRef = useRef<Record<number, string>>({})

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch(`/api/admin/payouts/specialists?week=${week}`)
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.error || 'Could not load specialist payouts.')
      setData(body)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load specialist payouts.')
    } finally {
      setLoading(false)
    }
  }, [week])

  useEffect(() => { load() }, [load])

  const markPaid = async (row: PayoutRow) => {
    setBusyId(row.specialist_id)
    setNotice('')
    try {
      payoutKeysRef.current[row.specialist_id] ||= newIdempotencyKey()
      const response = await fetch('/api/admin/payouts/specialists', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Idempotency-Key': payoutKeysRef.current[row.specialist_id] },
        body: JSON.stringify({ ticketIds: row.ticket_ids, reference: reference.trim() || undefined }),
      })
      const body = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(body.error || 'Could not mark these payouts as paid.')
      delete payoutKeysRef.current[row.specialist_id]
      setNotice(`Marked ${body.updated} ticket(s) for ${row.specialist} as paid (${formatGhs(body.totalGhs)}).`)
      await load()
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Could not mark these payouts as paid.')
    } finally {
      setBusyId(null)
    }
  }

  const allTimeById = new Map((data?.allTime || []).map((r) => [r.specialist_id, r]))

  return (
    <section className={`${panel} p-5`} aria-label="Specialist payouts">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="text-base font-bold text-white">Specialist payouts</h3>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-400">
            Specialist fees earned on paid tickets that have not been settled yet, grouped by week of client payment.
          </p>
        </div>
        <a href={`/api/admin/payouts/specialists?format=csv&week=${week}`} className={secondaryButton} download>
          <Download className="size-4" /> CSV
        </a>
      </div>

      <div className="mt-4 grid gap-2 sm:grid-cols-3">
        <label><span className={label}>Week of (any day)</span><input type="date" value={week} onChange={(e) => setWeek(e.target.value)} className={`${input} mt-1`} /></label>
        <label className="sm:col-span-2">
          <span className={label}>Payout reference (optional)</span>
          <input value={reference} onChange={(e) => { payoutKeysRef.current = {}; setReference(e.target.value) }} placeholder="e.g. MoMo batch 2026-12" className={`${input} mt-1`} />
        </label>
      </div>
      {notice && <p role="status" className="mt-3 rounded-xl border border-cyan-300/20 bg-cyan-300/5 px-3 py-2 text-xs leading-5 text-cyan-100">{notice}</p>}

      {loading ? <LoadingState label="Loading payouts…" /> : error ? <ErrorState message={error} onRetry={load} /> : !data || data.rows.length === 0 ? (
        <EmptyState title="No unpaid specialist fees this week" hint="Fees on paid tickets appear here until you mark them paid." />
      ) : (
        <div className="mt-4 overflow-x-auto">
          <table className="w-full min-w-[640px] border-collapse text-left">
            <caption className="sr-only">Unpaid specialist earnings for the selected week</caption>
            <thead><tr className="border-b border-white/10">
              <th scope="col" className="px-4 py-3 text-left text-[11px] font-semibold uppercase tracking-wide text-slate-400">Specialist</th>
              <th scope="col" className="px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wide text-slate-400">Tickets</th>
              <th scope="col" className="px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wide text-slate-400">Unpaid this week</th>
              <th scope="col" className="px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wide text-slate-400">Unpaid all time</th>
              <th scope="col" className="px-4 py-3 text-right text-[11px] font-semibold uppercase tracking-wide text-slate-400">Action</th>
            </tr></thead>
            <tbody>
              {data.rows.map((row) => (
                <tr key={row.specialist_id} className="border-b border-white/[.06] align-middle">
                  <td className="px-4 py-3 text-sm font-medium text-slate-100">{row.specialist}</td>
                  <td className="px-4 py-3 text-right text-sm tabular-nums text-slate-200">{row.tickets}</td>
                  <td className="px-4 py-3 text-right text-sm font-semibold tabular-nums text-slate-100">{formatGhs(row.total_fee)}</td>
                  <td className="px-4 py-3 text-right text-sm tabular-nums text-slate-300">{formatGhs(allTimeById.get(row.specialist_id)?.total_fee ?? row.total_fee)}</td>
                  <td className="px-4 py-3 text-right">
                    <button type="button" disabled={busyId === row.specialist_id} onClick={() => markPaid(row)} className={`${primaryButton} !min-h-11 !px-3 !text-xs`}>
                      <Check className="size-4" /> {busyId === row.specialist_id ? 'Marking…' : 'Mark paid'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot><tr className="border-t border-white/10">
              <td className="px-4 py-3 text-sm font-bold text-white">Total this week</td>
              <td className="px-4 py-3 text-right text-sm font-bold tabular-nums text-white">{data.rows.reduce((s, r) => s + r.tickets, 0)}</td>
              <td className="px-4 py-3 text-right text-sm font-bold tabular-nums text-white">{formatGhs(data.totalFee)}</td>
              <td colSpan={2} />
            </tr></tfoot>
          </table>
        </div>
      )}
    </section>
  )
}
