'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { Check, CreditCard, Loader2, RefreshCw, Send } from 'lucide-react'
import { EmptyState, ErrorState, LoadingState, dangerButton, formatDate, formatGhs, input, label, panel, secondaryButton } from '@/components/admin/ui'
import { newIdempotencyKey } from '@/lib/idempotency-key'

type PaymentRow = {
  id: number; reference: string; status: string; amountGhs: number; expectedGhs: number; currency: string
  channel: string | null; feesGhs: number | null; paidAt: string | null; linkExpiresAt: string | null; createdAt: string
  ticketRef: string; ticketStatus: string | null; priceGhs: number | null
}
type Mismatch = { reference: string; ticketRef: string; issue: string }
type Data = { payments: PaymentRow[]; reconciliation: { liveChecked: boolean; mismatchCount: number; mismatches: Mismatch[] } }

const STATUS_TONE: Record<string, string> = {
  paid: 'border-emerald-300/30 bg-emerald-300/10 text-emerald-200',
  pending: 'border-amber-300/30 bg-amber-300/10 text-amber-200',
  failed: 'border-rose-300/30 bg-rose-300/10 text-rose-200',
  abandoned: 'border-white/15 bg-white/[0.04] text-slate-400',
  refunded: 'border-fuchsia-300/30 bg-fuchsia-300/10 text-fuchsia-200',
  partially_refunded: 'border-fuchsia-300/30 bg-fuchsia-300/10 text-fuchsia-200',
  expired: 'border-white/15 bg-white/[0.04] text-slate-400',
}

/** Paystack payments + reconciliation (record_payments capability; hidden when forbidden). */
export function PaymentsPanel() {
  const [data, setData] = useState<Data | null>(null)
  const [hidden, setHidden] = useState(false)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [refundAmounts, setRefundAmounts] = useState<Record<number, string>>({})
  const refundKeysRef = useRef<Record<number, string>>({})

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/admin/payments')
      if (res.status === 403) { setHidden(true); return }
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || 'Could not load payments.')
      setData(body)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load payments.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const act = async (paymentId: number, action: string, extra?: Record<string, unknown>) => {
    setBusyId(paymentId)
    setNotice('')
    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' }
      if (action === 'refund') {
        refundKeysRef.current[paymentId] ||= newIdempotencyKey()
        headers['Idempotency-Key'] = refundKeysRef.current[paymentId]
      }
      const res = await fetch('/api/admin/payments', {
        method: 'POST',
        headers,
        body: JSON.stringify({ action, paymentId, ...extra }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || 'That action failed.')
      if (action === 'resend' && body.authorizationUrl) {
        const anchor = document.createElement('a')
        anchor.href = body.authorizationUrl as string
        anchor.rel = 'noopener'
        document.body.appendChild(anchor)
        anchor.click()
        anchor.remove()
      }
      setNotice(
        action === 'resend' ? 'New payment link created.' :
        action === 'verify' ? 'Verification checked.' :
        'Refund started at Paystack.',
      )
      if (action === 'refund') delete refundKeysRef.current[paymentId]
      await load()
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'That action failed.')
    } finally {
      setBusyId(null)
    }
  }

  if (hidden) return null
  if (loading) return <LoadingState label="Loading payments…" />
  if (error) return <ErrorState message={error} onRetry={load} />
  if (!data) return null

  return (
    <section className={`${panel} mt-6 p-5`} aria-label="Paystack payments">
      <h3 className="flex items-center gap-2 text-base font-bold text-white"><CreditCard className="size-4 text-cyan-300" /> Paystack payments</h3>
      <p className="mt-1 text-xs leading-5 text-slate-400">
        Online payments recorded from verified Paystack transactions. Specialist and agent payouts stay manual MoMo batches.
      </p>
      {notice && <p role="status" className="mt-3 rounded-xl border border-cyan-300/20 bg-cyan-300/5 px-3 py-2 text-xs leading-5 text-cyan-100">{notice}</p>}

      {data.reconciliation.mismatchCount > 0 && (
        <div role="alert" className="mt-3 rounded-xl border border-amber-300/30 bg-amber-300/10 px-3 py-2 text-xs leading-5 text-amber-100">
          <span className="font-bold">{data.reconciliation.mismatchCount} reconciliation mismatch(es)</span>
          {data.reconciliation.liveChecked ? ' against recent Paystack transactions.' : ' in ledger checks (live Paystack list unavailable).'}
          <ul className="mt-1 list-disc pl-5">
            {data.reconciliation.mismatches.slice(0, 5).map((m, i) => (
              <li key={`${m.reference}-${i}`}><span className="font-mono">{m.reference}</span>{m.ticketRef ? ` (${m.ticketRef})` : ''} — {m.issue}</li>
            ))}
          </ul>
        </div>
      )}

      {data.payments.length === 0 ? (
        <EmptyState title="No online payments yet" hint="When a client pays a quote link, the verified payment appears here automatically." icon={<CreditCard className="size-5" />} />
      ) : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full min-w-[820px] border-collapse text-left">
            <caption className="sr-only">Paystack payments with reconciliation status</caption>
            <thead><tr className="border-b border-white/10 text-[10px] uppercase tracking-[.12em] text-slate-500">
              <th scope="col" className="px-3 py-3">Reference</th>
              <th scope="col" className="px-3 py-3">Ticket</th>
              <th scope="col" className="px-3 py-3">Amount</th>
              <th scope="col" className="px-3 py-3">Status</th>
              <th scope="col" className="px-3 py-3">Channel / fees</th>
              <th scope="col" className="px-3 py-3">When</th>
              <th scope="col" className="px-3 py-3 text-right">Actions</th>
            </tr></thead>
            <tbody>
              {data.payments.map((p) => (
                <tr key={p.id} className="border-b border-white/[.06] align-top">
                  <td className="px-3 py-3 font-mono text-[11px] text-cyan-200">{p.reference}</td>
                  <td className="px-3 py-3 text-xs text-slate-300">
                    <span className="font-mono">{p.ticketRef}</span>
                    <span className="block text-[11px] text-slate-500">{p.ticketStatus || ''}{p.priceGhs != null ? ` · quote ${formatGhs(String(p.priceGhs))}` : ''}</span>
                  </td>
                  <td className="px-3 py-3 text-xs font-semibold text-white">{formatGhs(String(p.amountGhs))} <span className="text-slate-500">{p.currency}</span></td>
                  <td className="px-3 py-3"><span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${STATUS_TONE[p.status] || STATUS_TONE.pending}`}>{p.status}</span></td>
                  <td className="px-3 py-3 text-xs text-slate-400">{p.channel || '—'}{p.feesGhs != null ? <span className="block text-[11px] text-slate-500">fees {formatGhs(String(p.feesGhs))}</span> : null}</td>
                  <td className="px-3 py-3 text-xs text-slate-400">{formatDate(p.paidAt || p.createdAt)}</td>
                  <td className="px-3 py-3">
                    <div className="flex flex-wrap items-center justify-end gap-2">
                      {p.status === 'pending' && (
                        <button type="button" disabled={busyId === p.id} onClick={() => void act(p.id, 'resend')} className={`${secondaryButton} !min-h-11 !px-2.5 !text-[11px]`}>
                          {busyId === p.id ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />} Resend link
                        </button>
                      )}
                      {(p.status === 'pending' || p.status === 'failed') && (
                        <button type="button" disabled={busyId === p.id} onClick={() => void act(p.id, 'verify')} className={`${secondaryButton} !min-h-11 !px-2.5 !text-[11px]`}>
                          <RefreshCw className="size-3.5" /> Verify now
                        </button>
                      )}
                      {p.status === 'paid' && (
                        <span className="flex items-center gap-2">
                          <label>
                            <span className={label}>Refund GHS</span>
                            <input type="number" min="0" step="0.01" value={refundAmounts[p.id] || ''} onChange={(e) => { delete refundKeysRef.current[p.id]; setRefundAmounts((cur) => ({ ...cur, [p.id]: e.target.value })) }} placeholder={String(p.amountGhs)} className={`${input} mt-1 !w-28`} />
                          </label>
                          <button type="button" disabled={busyId === p.id} onClick={() => void act(p.id, 'refund', { amountGhs: refundAmounts[p.id] ? Number(refundAmounts[p.id]) : undefined })} className={`${dangerButton} !min-h-11 !px-2.5 !text-[11px]`}>
                            <Check className="size-3.5" /> Refund
                          </button>
                        </span>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  )
}
