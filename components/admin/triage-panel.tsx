'use client'

import { useCallback, useEffect, useState } from 'react'
import { AlertTriangle, Check, Copy, Loader2, Sparkles, X } from 'lucide-react'
import { input, label, secondaryButton } from '@/components/admin/ui'

type Payload = {
  lane?: string
  complexity?: string
  urgency?: string
  priceLow?: number
  priceHigh?: number
  specialistId?: number | null
  specialistName?: string | null
  missingInfo?: string[]
  integrityFlag?: boolean
  integrityReason?: string | null
  draftTemplateTitle?: string | null
  draftReply?: string | null
  estimatorApplied?: boolean
}

type Suggestion = { id: number; status: string; payload: Payload; createdAt: string }
type Staff = { id: number; name: string }

export function TriagePanel({ ticketId, assignable, onUseDraft, onChanged }: {
  ticketId: number
  assignable: Staff[]
  onUseDraft: (templateTitle: string | null, body: string) => void
  onChanged: () => void
}) {
  const [suggestions, setSuggestions] = useState<Suggestion[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')

  const latest = suggestions[0] || null
  const pending = latest?.status === 'pending' ? latest : null

  const [lane, setLane] = useState('')
  const [complexity, setComplexity] = useState('medium')
  const [urgency, setUrgency] = useState('')
  const [priceLow, setPriceLow] = useState('')
  const [priceHigh, setPriceHigh] = useState('')
  const [specialistId, setSpecialistId] = useState('')
  const [integrityFlag, setIntegrityFlag] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch(`/api/admin/tickets/${ticketId}/triage`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not load the triage suggestion.')
      const rows = (Array.isArray(data.suggestions) ? data.suggestions : []) as Suggestion[]
      setSuggestions(rows)
      const p = rows[0]?.status === 'pending' ? rows[0].payload : null
      if (p) {
        setLane(p.lane || '')
        setComplexity(p.complexity || 'medium')
        setUrgency(p.urgency || '')
        setPriceLow(p.priceLow !== undefined ? String(p.priceLow) : '')
        setPriceHigh(p.priceHigh !== undefined ? String(p.priceHigh) : '')
        setSpecialistId(p.specialistId ? String(p.specialistId) : '')
        setIntegrityFlag(!!p.integrityFlag)
      }
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load the triage suggestion.')
    } finally {
      setLoading(false)
    }
  }, [ticketId])

  useEffect(() => { load() }, [load])

  const run = async () => {
    setBusy(true)
    setNotice('')
    try {
      const response = await fetch(`/api/admin/tickets/${ticketId}/triage`, { method: 'POST' })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Triage unavailable right now.')
      setNotice('Suggestion ready below — nothing has been changed on the ticket yet.')
      await load()
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Triage unavailable right now.')
    } finally {
      setBusy(false)
    }
  }

  const decide = async (action: 'accept' | 'edit' | 'dismiss') => {
    if (!pending) return
    setBusy(true)
    setNotice('')
    try {
      const original = pending.payload
      const edits = {
        lane, complexity, urgency,
        priceLow: Number(priceLow) || 0,
        priceHigh: Number(priceHigh) || 0,
        specialistId: specialistId ? Number(specialistId) : null,
        integrityFlag,
        integrityReason: original.integrityReason ?? null,
      }
      const dirty = JSON.stringify(edits) !== JSON.stringify({
        lane: original.lane || '', complexity: original.complexity || 'medium', urgency: original.urgency || '',
        priceLow: original.priceLow ?? 0, priceHigh: original.priceHigh ?? 0,
        specialistId: original.specialistId ?? null, integrityFlag: !!original.integrityFlag,
        integrityReason: original.integrityReason ?? null,
      })
      const response = await fetch(`/api/admin/tickets/${ticketId}/triage/decide`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ suggestionId: pending.id, action: dirty && action === 'accept' ? 'edit' : action, edits: action === 'dismiss' ? {} : edits }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not save that decision.')
      setNotice(action === 'dismiss' ? 'Suggestion dismissed — the ticket is unchanged.' : 'Suggestion accepted and applied to the ticket.')
      await load()
      onChanged()
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Could not save that decision.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4" aria-label="Triage suggestion">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.14em] text-slate-400">
          <Sparkles className="size-4 text-cyan-300" /> Triage suggestion
        </h3>
        {!pending && (
          <button type="button" disabled={busy} onClick={run} className={secondaryButton}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4" />} Run triage
          </button>
        )}
      </div>

      {notice && <p role="status" className="mt-2 text-xs leading-5 text-cyan-200">{notice}</p>}

      {loading ? (
        <p className="mt-3 text-xs text-slate-500">Loading suggestion…</p>
      ) : error ? (
        <div className="mt-3 rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
          <p className="text-xs leading-5 text-slate-300">Suggestion unavailable — {error}</p>
          <button type="button" onClick={load} className={`${secondaryButton} mt-2 !min-h-11`}>Retry</button>
        </div>
      ) : !pending ? (
        <p className="mt-2 text-xs leading-5 text-slate-400">
          {latest
            ? `Latest suggestion was ${latest.status}. Run triage again for a fresh suggestion.`
            : 'No suggestion yet. Run triage to get a lane, price range and specialist suggestion — an admin always decides.'}
        </p>
      ) : (
        <>
          <div className="mt-3 grid gap-2 sm:grid-cols-2">
            <label><span className={label}>Lane</span><input value={lane} onChange={(e) => setLane(e.target.value)} className={`${input} mt-1`} /></label>
            <label>
              <span className={label}>Complexity</span>
              <select value={complexity} onChange={(e) => setComplexity(e.target.value)} className={`${input} mt-1`}>
                {['low', 'medium', 'high'].map((c) => <option key={c} value={c}>{c}</option>)}
              </select>
            </label>
            <label><span className={label}>Urgency</span><input value={urgency} onChange={(e) => setUrgency(e.target.value)} className={`${input} mt-1`} /></label>
            <label>
              <span className={label}>Suggested specialist</span>
              <select value={specialistId} onChange={(e) => setSpecialistId(e.target.value)} className={`${input} mt-1`}>
                <option value="">No suggestion</option>
                {assignable.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
              </select>
            </label>
            <label><span className={label}>Price low (GHS)</span><input type="number" min={0} step="1" value={priceLow} onChange={(e) => setPriceLow(e.target.value)} className={`${input} mt-1`} /></label>
            <label><span className={label}>Price high (GHS)</span><input type="number" min={0} step="1" value={priceHigh} onChange={(e) => setPriceHigh(e.target.value)} className={`${input} mt-1`} /></label>
          </div>

          {pending.payload.missingInfo && pending.payload.missingInfo.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-bold text-slate-300">Missing information</p>
              <ul className="mt-1 list-disc pl-5 text-xs leading-5 text-slate-400">
                {pending.payload.missingInfo.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </div>
          )}

          <label className="mt-3 flex min-h-11 cursor-pointer items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-xs text-slate-200">
            <input type="checkbox" checked={integrityFlag} onChange={(e) => setIntegrityFlag(e.target.checked)} className="size-4 accent-amber-400" />
            <span className="inline-flex items-center gap-1.5"><AlertTriangle className="size-3.5 text-amber-300" /> Integrity flag{pending.payload.integrityReason ? ` — ${pending.payload.integrityReason}` : ''}</span>
          </label>

          {pending.payload.draftReply && (
            <div className="mt-3">
              <p className="text-xs font-bold text-slate-300">Draft reply to client {pending.payload.draftTemplateTitle ? `(${pending.payload.draftTemplateTitle})` : ''}</p>
              <p className="mt-1 whitespace-pre-wrap rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2 text-xs leading-5 text-slate-300">{pending.payload.draftReply}</p>
              <div className="mt-2 flex flex-wrap gap-2">
                <button type="button" onClick={() => { onUseDraft(pending.payload.draftTemplateTitle || null, pending.payload.draftReply || '') }} className={secondaryButton}>
                  <Copy className="size-4" /> Edit in canned replies
                </button>
              </div>
            </div>
          )}

          <div className="mt-4 flex flex-wrap gap-2">
            <button type="button" disabled={busy} onClick={() => decide('accept')} className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#00F0FF] px-4 text-sm font-bold text-[#060B14] transition hover:bg-[#F8FAFC] disabled:opacity-50">
              <Check className="size-4" /> Accept suggestion
            </button>
            <button type="button" disabled={busy} onClick={() => decide('dismiss')} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-rose-400/25 bg-rose-500/10 px-4 text-sm font-semibold text-rose-200 transition hover:bg-rose-500/20 disabled:opacity-50">
              <X className="size-4" /> Dismiss
            </button>
          </div>
          <p className="mt-2 text-[11px] leading-4 text-slate-500">Accepting applies the specialist and price above. Nothing changes until you accept.</p>
        </>
      )}
    </section>
  )
}
