'use client'

import { useCallback, useEffect, useState } from 'react'
import { HardDrive, Loader2, Trash2 } from 'lucide-react'
import { dangerButton, formatDate } from '@/components/admin/ui'

type Health = {
  mode: 'r2' | 'supabase'
  limitGb: number
  usedBytes: number
  deliverablesBytes: number
  pct: number | null
  level: 'ok' | 'warning' | 'critical' | 'unknown'
  dueCount: number
  largest: Array<{ ticketId: string; sizeBytes: number }>
  truncated: boolean
}

function formatBytes(bytes: number): string {
  if (!bytes) return '0 B'
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`
}

const LEVEL_TONE = {
  ok: 'border-emerald-300/30 bg-emerald-300/10 text-emerald-200',
  warning: 'border-amber-300/30 bg-amber-300/10 text-amber-200',
  critical: 'border-rose-300/30 bg-rose-300/10 text-rose-200',
  unknown: 'border-white/15 bg-white/[0.04] text-slate-400',
} as const

/** Owner storage health card for the Setup checklist (usage vs plan limit, due deletions, cleanup). */
export function StorageHealthCard() {
  const [health, setHealth] = useState<Health | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [notice, setNotice] = useState('')

  const load = useCallback(async () => {
    setError('')
    try {
      const res = await fetch('/api/admin/storage-health')
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not load storage health.')
      setHealth(data)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load storage health.')
    }
  }, [])

  useEffect(() => { load() }, [load])

  const deleteExpired = async () => {
    if (!window.confirm('Delete every deliverable file past its retention date now? Expired records stay as the text manifest.')) return
    setBusy(true)
    setNotice('')
    try {
      const res = await fetch('/api/admin/storage-health', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_expired' }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Cleanup failed.')
      setNotice(`Deleted ${data.expired ?? 0} expired and ${data.abandoned ?? 0} abandoned draft file(s).`)
      if (data.health) setHealth(data.health)
      else await load()
    } catch (caught) {
      setNotice(caught instanceof Error ? caught.message : 'Cleanup failed.')
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="mt-6 rounded-2xl border border-white/10 bg-white/[0.03] p-4" aria-label="Storage health">
      <div className="flex flex-wrap items-center gap-2">
        <h3 className="flex items-center gap-2 text-sm font-bold text-white"><HardDrive className="size-4 text-cyan-300" /> Storage health</h3>
        {health && (
          <span className={`rounded-full border px-2 py-0.5 text-[10px] font-bold ${LEVEL_TONE[health.level]}`}>
            {health.pct == null ? 'Usage unknown' : `${health.pct}% of ${health.limitGb} GB`}
          </span>
        )}
      </div>
      {error && <p role="alert" className="mt-2 text-xs text-rose-300">{error}</p>}
      {notice && <p role="status" className="mt-2 text-xs text-cyan-100">{notice}</p>}
      {!health && !error && <p className="mt-2 flex items-center gap-2 text-xs text-slate-400"><Loader2 className="size-4 animate-spin" /> Measuring storage…</p>}
      {health && (
        <>
          <div className="mt-3 h-3 overflow-hidden rounded-full bg-white/10" role="img" aria-label={health.pct == null ? 'Storage usage unknown' : `${health.pct} percent of the ${health.limitGb} GB plan limit used`}>
            <div className={`h-full ${health.level === 'critical' ? 'bg-rose-400' : health.level === 'warning' ? 'bg-amber-400' : 'bg-cyan-400'}`} style={{ width: `${Math.min(100, health.pct ?? 0)}%` }} />
          </div>
          <dl className="mt-3 grid gap-2 text-xs sm:grid-cols-2">
            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <dt className="text-slate-500">Used ({health.mode === 'r2' ? 'R2 bucket' : 'Supabase Storage'})</dt>
              <dd className="mt-0.5 font-semibold text-slate-100">{formatBytes(health.usedBytes)} of {health.limitGb} GB{health.truncated ? ' (scan capped)' : ''}</dd>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <dt className="text-slate-500">Deliverables (live files)</dt>
              <dd className="mt-0.5 font-semibold text-slate-100">{formatBytes(health.deliverablesBytes)}</dd>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <dt className="text-slate-500">Due for deletion (7 days)</dt>
              <dd className="mt-0.5 font-semibold text-slate-100">{health.dueCount} file(s)</dd>
            </div>
            <div className="rounded-xl border border-white/10 bg-white/[0.03] px-3 py-2">
              <dt className="text-slate-500">Largest tickets</dt>
              <dd className="mt-0.5 font-semibold text-slate-100">
                {health.largest.length ? health.largest.map((t) => `${t.ticketId}: ${formatBytes(t.sizeBytes)}`).join(' · ') : '—'}
              </dd>
            </div>
          </dl>
          {health.level === 'critical' && <p role="alert" className="mt-2 text-xs text-rose-200">Storage is above 90% of the plan limit — delete expired files or raise the limit in Settings.</p>}
          {health.level === 'warning' && <p role="alert" className="mt-2 text-xs text-amber-200">Storage is above 70% of the plan limit.</p>}
          <button type="button" disabled={busy} onClick={() => void deleteExpired()} className={`${dangerButton} mt-3`}>
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Trash2 className="size-4" />} Delete expired now
          </button>
          <p className="mt-1 text-[11px] text-slate-500">Last measured {formatDate(new Date().toISOString())}. Expired records remain as the text manifest (names, sizes, checksums).</p>
        </>
      )}
    </section>
  )
}
