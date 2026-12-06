'use client'

import { useCallback, useEffect, useState } from 'react'
import { Loader2, Sunrise } from 'lucide-react'
import { panel, secondaryButton } from '@/components/admin/ui'

type Digest = {
  digestDate: string
  content: string
  stats: { overdueCount?: number; dueSoonCount?: number; atRisk?: number } | null
  createdAt: string
}

export function MorningDigestCard({ canRun }: { canRun: boolean }) {
  const [digest, setDigest] = useState<Digest | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [running, setRunning] = useState(false)

  const load = useCallback(async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch('/api/admin/morning-digest')
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not load the digest.')
      setDigest(data.digest ?? null)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load the digest.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { load() }, [load])

  const runNow = async () => {
    setRunning(true)
    setError('')
    try {
      const response = await fetch('/api/admin/agents/digest', { method: 'POST' })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Digest unavailable right now.')
      await load()
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Digest unavailable right now.')
    } finally {
      setRunning(false)
    }
  }

  return (
    <section className={`${panel} mt-6 p-5`} aria-label="Morning digest">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 className="flex items-center gap-2 text-base font-bold text-white">
            <Sunrise className="size-4 text-cyan-300" /> Morning digest
            {digest && <span className="text-xs font-medium text-slate-400">{digest.digestDate}</span>}
          </h3>
          {digest?.stats && (
            <p className="mt-1 text-xs text-slate-400">
              {digest.stats.atRisk ?? 0} at risk · {digest.stats.overdueCount ?? 0} overdue · {digest.stats.dueSoonCount ?? 0} due within 24h
            </p>
          )}
        </div>
        {canRun && (
          <button type="button" disabled={running} onClick={runNow} className={secondaryButton}>
            {running ? <Loader2 className="size-4 animate-spin" /> : <Sunrise className="size-4" />} Run now
          </button>
        )}
      </div>

      {loading ? (
        <p className="mt-3 text-xs text-slate-500">Loading digest…</p>
      ) : error ? (
        <div className="mt-3">
          <p role="alert" className="text-xs leading-5 text-rose-200">Digest unavailable — {error}</p>
          <button type="button" onClick={load} className={`${secondaryButton} mt-2 !min-h-11`}>Retry</button>
        </div>
      ) : !digest ? (
        <p className="mt-2 text-xs leading-5 text-slate-400">No digest yet — the first one runs at 07:30 GMT{canRun ? ', or run one now' : ''}.</p>
      ) : (
        <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-200">{digest.content}</p>
      )}
    </section>
  )
}
