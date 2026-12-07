'use client'

import { useCallback, useEffect, useState } from 'react'
import { Check, Loader2, Trophy, X } from 'lucide-react'
import { EmptyState, ErrorState, LoadingState, dangerButton, formatDate, input, label, panel, primaryButton, secondaryButton } from '@/components/admin/ui'

type Metrics = { userId?: number; name?: string; paidJobs?: number; earnedGhs?: number; referrals?: number; ratingsCount?: number; avgRating?: number | null; rank?: number }
type Gates = { passed?: boolean; failures?: string[]; notes?: string[] }
type CaseRow = {
  id: number; userId: number; userName: string; userEmail: string; targetRole: string; source: string; status: string
  metrics: Metrics | null; gates: Gates | null; reason: string | null; probationEndsAt: string | null; decidedAt: string | null; createdAt: string
}
type SnapshotRow = { id: number; periodMonth: string; status: string; snapshotAt: string; disputeUntil: string; rows: Metrics[] }
type PromotionsData = {
  cases: CaseRow[]
  snapshots: SnapshotRow[]
  rules: Record<string, number>
  labels: Record<string, string>
}

const STATUS_TONE: Record<string, string> = {
  nominated: 'border-cyan-300/30 bg-cyan-300/10 text-cyan-200',
  eligible: 'border-emerald-300/30 bg-emerald-300/10 text-emerald-200',
  probation: 'border-amber-300/30 bg-amber-300/10 text-amber-200',
  demotion_review: 'border-rose-300/30 bg-rose-300/10 text-rose-200',
  confirmed: 'border-emerald-300/30 bg-emerald-300/10 text-emerald-200',
  reverted: 'border-white/15 bg-white/[0.04] text-slate-400',
  rejected: 'border-white/15 bg-white/[0.04] text-slate-400',
  demoted: 'border-rose-300/30 bg-rose-300/10 text-rose-200',
}

function metricsText(m: Metrics | null): string {
  if (!m) return '—'
  const bits: string[] = []
  if (typeof m.rank === 'number' && m.rank > 0) bits.push(`rank #${m.rank}`)
  if (typeof m.paidJobs === 'number') bits.push(`${m.paidJobs} paid`)
  if (typeof m.earnedGhs === 'number') bits.push(`GHS ${m.earnedGhs}`)
  if (typeof m.referrals === 'number') bits.push(`${m.referrals} referrals`)
  return bits.join(' · ') || '—'
}

export function PromotionsPanel({ canEditRules }: { canEditRules: boolean }) {
  const [data, setData] = useState<PromotionsData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [busyId, setBusyId] = useState<number | string | null>(null)
  const [ruleEdits, setRuleEdits] = useState<Record<string, string>>({})

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const res = await fetch('/api/admin/promotions')
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || 'Could not load promotions.')
      setData(body)
      setRuleEdits(Object.fromEntries(Object.entries(body.rules || {}).map(([k, v]) => [k, String(v)])))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load promotions.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const decide = async (caseId: number, action: string) => {
    setBusyId(caseId)
    setNotice('')
    try {
      const res = await fetch(`/api/admin/promotions/${caseId}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || 'Could not save that decision.')
      setNotice('Decision saved.')
      await load()
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Could not save that decision.')
    } finally {
      setBusyId(null)
    }
  }

  const saveRule = async (key: string) => {
    setBusyId(`rule:${key}`)
    setNotice('')
    try {
      const res = await fetch('/api/admin/promotions', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key, value: Number(ruleEdits[key]) }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || 'Could not save the rule.')
      setNotice('Promotion rule saved.')
      await load()
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Could not save the rule.')
    } finally {
      setBusyId(null)
    }
  }

  if (loading) return <LoadingState label="Loading promotions…" />
  if (error) return <ErrorState message={error} onRetry={load} />
  if (!data) return null

  return (
    <div className="mt-6 flex flex-col gap-4">
      <section className={`${panel} p-5`} aria-label="Promotion queue">
        <h3 className="flex items-center gap-2 text-base font-bold text-white"><Trophy className="size-4 text-cyan-300" /> Promotion queue</h3>
        <p className="mt-1 max-w-3xl text-xs leading-5 text-slate-400">
          Monthly GMT snapshots rank referrers by paid jobs, then earnings. After the dispute window, top referrers passing the quality gates become eligible. Approval starts 30-day earned probation as Community Admin; the daily check confirms or reverts it. Nobody can approve their own case.
        </p>
        {notice && <p role="status" className="mt-3 rounded-xl border border-cyan-300/20 bg-cyan-300/5 px-3 py-2 text-xs leading-5 text-cyan-100">{notice}</p>}
        {data.cases.length === 0 ? (
          <EmptyState title="No promotion cases yet" hint="Cases appear after the first monthly snapshot finalizes, or when an owner nominates someone from People or the leaderboard." icon={<Trophy className="size-5" />} />
        ) : (
          <ul className="mt-3 divide-y divide-white/[.06]">
            {data.cases.map((c) => (
              <li key={c.id} className="flex flex-wrap items-start gap-3 py-3">
                <div className="min-w-0 flex-1">
                  <p className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-white">{c.userName}</span>
                    <span className={`rounded-full border px-2 py-0.5 text-[11px] font-bold ${STATUS_TONE[c.status] || STATUS_TONE.nominated}`}>{c.status.replace('_', ' ')}</span>
                    <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] text-slate-300">{c.source}</span>
                  </p>
                  <p className="mt-0.5 text-xs text-slate-400">{metricsText(c.metrics)}{c.probationEndsAt ? ` · probation ends ${formatDate(c.probationEndsAt)}` : ''}</p>
                  {c.gates?.failures?.length ? <p className="mt-0.5 text-[11px] text-amber-200">Gates: {c.gates.failures.join('; ')}</p> : null}
                  {c.reason && <p className="mt-0.5 text-[11px] text-slate-500">{c.reason}</p>}
                </div>
                <div className="flex flex-wrap gap-2">
                  {(c.status === 'nominated' || c.status === 'eligible') && (
                    <>
                      <button type="button" disabled={busyId === c.id} onClick={() => void decide(c.id, 'approve')} className={`${primaryButton} !min-h-11`}>
                        {busyId === c.id ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Approve probation
                      </button>
                      <button type="button" disabled={busyId === c.id} onClick={() => void decide(c.id, 'reject')} className={`${dangerButton} !min-h-11`}>
                        <X className="size-4" /> Reject
                      </button>
                    </>
                  )}
                  {c.status === 'probation' && (
                    <>
                      <button type="button" disabled={busyId === c.id} onClick={() => void decide(c.id, 'confirm')} className={`${primaryButton} !min-h-11`}>
                        <Check className="size-4" /> Confirm now
                      </button>
                      <button type="button" disabled={busyId === c.id} onClick={() => void decide(c.id, 'revert')} className={`${dangerButton} !min-h-11`}>
                        <X className="size-4" /> Revert
                      </button>
                    </>
                  )}
                  {(c.status === 'demotion_review' || c.status === 'confirmed') && (
                    <button type="button" disabled={busyId === c.id} onClick={() => void decide(c.id, 'demote')} className={`${dangerButton} !min-h-11`}>
                      <X className="size-4" /> Demote
                    </button>
                  )}
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={`${panel} p-5`} aria-label="Monthly snapshots">
        <h3 className="text-base font-bold text-white">Monthly snapshots</h3>
        {data.snapshots.length === 0 ? (
          <p className="mt-2 text-xs text-slate-500">No snapshots yet — the first is created for last month by the daily promotions cron.</p>
        ) : (
          <ul className="mt-2 divide-y divide-white/[.06]">
            {data.snapshots.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center gap-2 py-2.5">
                <span className="font-mono text-xs font-bold text-cyan-200">{String(s.periodMonth).slice(0, 7)}</span>
                <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[11px] font-bold text-slate-300">{s.status.replace('_', ' ')}</span>
                <span className="text-[11px] text-slate-500">
                  {s.status === 'dispute_window' ? `disputes until ${formatDate(s.disputeUntil)}` : `taken ${formatDate(s.snapshotAt)}`} · {(s.rows || []).length} referrers ranked
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section className={`${panel} p-5`} aria-label="Promotion rules">
        <h3 className="text-base font-bold text-white">Promotion rules (data)</h3>
        <p className="mt-1 text-xs leading-5 text-slate-400">Thresholds used by snapshots, gates, probation checks and demotion reviews. Owner only.</p>
        <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {Object.keys(data.rules).map((key) => (
            <div key={key} className="flex items-end gap-2">
              <label className="min-w-0 flex-1">
                <span className={label}>{data.labels[key] || key}</span>
                <input type="number" step="any" min={0} disabled={!canEditRules} value={ruleEdits[key] ?? ''} onChange={(e) => setRuleEdits((cur) => ({ ...cur, [key]: e.target.value }))} className={`${input} mt-1`} />
              </label>
              {canEditRules && (
                <button type="button" disabled={busyId === `rule:${key}`} onClick={() => void saveRule(key)} className={`${secondaryButton} !min-h-11`}>
                  {busyId === `rule:${key}` ? <Loader2 className="size-4 animate-spin" /> : <Check className="size-4" />} Save
                </button>
              )}
            </div>
          ))}
        </div>
        {!canEditRules && <p className="mt-2 text-[11px] text-slate-500">Only the owner can change these thresholds.</p>}
      </section>
    </div>
  )
}
