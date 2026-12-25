'use client'

import { useMemo, useState } from 'react'
import { Check, Copy, ListChecks, Loader2, RefreshCw } from 'lucide-react'
import { secondaryButton } from '@/components/admin/ui'

function parseSummary(text: string): { summary: string; checklist: string[]; missing: string[] } {
  const lines = text.split('\n')
  const checklist: string[] = []
  const missing: string[] = []
  let section: 'summary' | 'checklist' | 'missing' = 'summary'
  const summaryLines: string[] = []
  for (const raw of lines) {
    const line = raw.trim()
    if (/^requirements checklist:?$/i.test(line)) { section = 'checklist'; continue }
    if (/^missing details:?$/i.test(line)) { section = 'missing'; continue }
    if (!line) continue
    if (section === 'checklist') {
      const item = line.replace(/^[-*]\s*\[\s*\]\s*/, '').replace(/^[-*]\s*/, '')
      if (item) checklist.push(item)
    } else if (section === 'missing') {
      const item = line.replace(/^[-*]\s*/, '')
      if (item) missing.push(item)
    } else {
      summaryLines.push(line.replace(/^summary:\s*/i, ''))
    }
  }
  return { summary: summaryLines.join(' '), checklist, missing }
}

export function BriefHelperPanel({ ticketId }: { ticketId: number }) {
  const [text, setText] = useState<string | null>(null)
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [checked, setChecked] = useState<Set<number>>(new Set())
  const [copied, setCopied] = useState(false)

  const parsed = useMemo(() => (text ? parseSummary(text) : null), [text])

  const run = async () => {
    setLoading(true)
    setError('')
    try {
      const response = await fetch(`/api/admin/tickets/${ticketId}/brief-summary`, { method: 'POST' })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Suggestion unavailable.')
      setText(String(data.text || ''))
      setChecked(new Set())
      setCopied(false)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Suggestion unavailable.')
    } finally {
      setLoading(false)
    }
  }

  const copyChecklist = async () => {
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {}
  }

  return (
    <section className="rounded-2xl border border-white/10 bg-white/[0.03] p-4" aria-label="Brief summary checklist">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.14em] text-slate-400">
          <ListChecks className="size-4 text-cyan-300" /> Brief checklist (AI helper)
        </h3>
        <button type="button" disabled={loading} onClick={run} className={secondaryButton}>
          {loading ? <Loader2 className="size-4 animate-spin" /> : text ? <RefreshCw className="size-4" /> : <ListChecks className="size-4" />}
          {text ? 'Regenerate' : 'Summarize brief'}
        </button>
      </div>

      {loading ? (
        <p className="mt-3 text-xs text-slate-500">Preparing your checklist…</p>
      ) : error ? (
        <div className="mt-3">
          <p role="alert" className="text-xs leading-5 text-rose-200">Suggestion unavailable — {error}</p>
          <button type="button" onClick={run} className={`${secondaryButton} mt-2 !min-h-11`}>Retry</button>
        </div>
      ) : !parsed ? (
        <p className="mt-2 text-xs leading-5 text-slate-400">Generate a requirements checklist and missing-details list from this brief. Read-only — it never writes the work itself.</p>
      ) : (
        <div className="mt-3">
          {parsed.summary && <p className="text-sm leading-6 text-slate-200">{parsed.summary}</p>}
          {parsed.checklist.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-bold text-slate-300">Requirements checklist</p>
              <div className="mt-1">
                {parsed.checklist.map((item, i) => (
                  <label key={i} className="flex min-h-11 cursor-pointer items-center gap-3 rounded-lg px-1 text-sm text-slate-200 hover:bg-white/[0.03]">
                    <input
                      type="checkbox"
                      checked={checked.has(i)}
                      onChange={(e) => setChecked((cur) => {
                        const next = new Set(cur)
                        if (e.target.checked) next.add(i); else next.delete(i)
                        return next
                      })}
                      className="size-5 shrink-0 accent-cyan-400"
                    />
                    <span className={checked.has(i) ? 'text-slate-500 line-through' : ''}>{item}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
          {parsed.missing.length > 0 && (
            <div className="mt-3">
              <p className="text-xs font-bold text-amber-200">Missing details</p>
              <ul className="mt-1 list-disc pl-5 text-xs leading-5 text-slate-300">
                {parsed.missing.map((item, i) => <li key={i}>{item}</li>)}
              </ul>
            </div>
          )}
          <button type="button" onClick={copyChecklist} className={`${secondaryButton} mt-3`}>
            {copied ? <Check className="size-4" /> : <Copy className="size-4" />} {copied ? 'Copied' : 'Copy checklist'}
          </button>
        </div>
      )}
    </section>
  )
}
