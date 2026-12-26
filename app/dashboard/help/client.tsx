'use client'

import { useCallback, useEffect, useState } from 'react'
import { BookOpen, Check, ClipboardCheck, Download, Loader2, Search, ThumbsDown, ThumbsUp, X } from 'lucide-react'
import type { ManualAudience } from '@/lib/manual-md'
import { StorageHealthCard } from '@/components/admin/storage-health-card'

type IndexPage = { slug: string; title: string; lastReviewed: string; excerpt: string }
type Hit = { slug: string; title: string; excerpt: string; lastReviewed: string }
type CheckRow = { id: string; label: string; ok: boolean | null; detail?: string }

const AUDIENCE_LABEL: Record<ManualAudience, string> = {
  owner: 'Owner / Admin',
  specialist: 'Specialist',
  agent: 'Referral agent',
}

export function HelpCenterClient({ audience, canSetup, initialSlug }: { audience: ManualAudience; canSetup: boolean; initialSlug: string }) {
  const [pages, setPages] = useState<IndexPage[]>([])
  const [slug, setSlug] = useState(initialSlug)
  const [html, setHtml] = useState('')
  const [title, setTitle] = useState('')
  const [lastReviewed, setLastReviewed] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [q, setQ] = useState('')
  const [hits, setHits] = useState<Hit[]>([])
  const [voted, setVoted] = useState<boolean | null>(null)
  const [showReason, setShowReason] = useState(false)
  const [reason, setReason] = useState('')
  const [view, setView] = useState<'page' | 'setup'>('page')
  const [setup, setSetup] = useState<CheckRow[] | null>(null)
  const [setupLoading, setSetupLoading] = useState(false)
  const [setupError, setSetupError] = useState('')

  useEffect(() => {
    fetch('/api/manual')
      .then((r) => (r.ok ? r.json() : { pages: [] }))
      .then((d) => setPages(Array.isArray(d.pages) ? d.pages : []))
      .catch(() => setPages([]))
  }, [])

  const loadPage = useCallback(async (target: string) => {
    setLoading(true)
    setError('')
    setVoted(null)
    setShowReason(false)
    setReason('')
    try {
      const response = await fetch(`/api/manual/page?slug=${encodeURIComponent(target)}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Page not found.')
      setHtml(data.html || '')
      setTitle(data.title || target)
      setLastReviewed(data.lastReviewed || '')
      setSlug(target)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load this page.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadPage(slug) }, [loadPage]) // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const needle = q.trim()
    if (needle.length < 2) { setHits([]); return }
    let alive = true
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/manual?q=${encodeURIComponent(needle)}`)
        if (!response.ok || !alive) return
        const data = await response.json().catch(() => ({}))
        if (alive) setHits(Array.isArray(data.results) ? data.results : [])
      } catch {}
    }, 250)
    return () => { alive = false; clearTimeout(timer) }
  }, [q])

  const loadSetup = async () => {
    setView('setup')
    setSetupLoading(true)
    setSetupError('')
    try {
      const response = await fetch('/api/admin/setup-checklist')
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not load the checklist.')
      setSetup(Array.isArray(data.checks) ? data.checks : [])
    } catch (caught) {
      setSetupError(caught instanceof Error ? caught.message : 'Could not load the checklist.')
    } finally {
      setSetupLoading(false)
    }
  }

  const vote = async (helpful: boolean) => {
    setVoted(helpful)
    try {
      await fetch('/api/manual/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, helpful, reason: helpful ? undefined : reason || undefined }),
      })
    } catch {}
  }

  const openSlug = (target: string) => {
    setView('page')
    setSlug(target)
  }

  return (
    <main className="min-h-screen bg-[#0C475A] px-4 py-8 text-white sm:px-6">
      <div className="mx-auto max-w-6xl print:max-w-none">
        <header className="flex flex-wrap items-start justify-between gap-3 print:hidden">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.18em] text-cyan-300"><BookOpen className="size-3.5" /> Help center</p>
            <h1 className="mt-2 text-2xl font-bold sm:text-3xl">Gemini Nexus manual</h1>
            <p className="mt-1 text-sm text-slate-400">For {AUDIENCE_LABEL[audience]}s · step-by-step guides for everything in the dashboard.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            {canSetup && (
              <button type="button" onClick={view === 'setup' ? () => setView('page') : loadSetup} className="inline-flex min-h-11 items-center gap-2 rounded-xl border border-white/15 bg-white/[0.04] px-4 text-xs font-semibold text-slate-100 hover:border-cyan-300/40">
                <ClipboardCheck className="size-4" /> {view === 'setup' ? 'Back to manual' : 'Setup checklist'}
              </button>
            )}
            <a href="/api/manual/pdf" download className="inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--c3)] px-4 text-xs font-bold text-[var(--ink)] hover:bg-[color-mix(in_srgb,var(--c3)_80%,white)]">
              <Download className="size-4" /> Download manual (PDF)
            </a>
          </div>
        </header>

        {view === 'setup' ? (
          <section className="mt-8" aria-label="Setup checklist">
            <h2 className="text-xl font-bold">Setup checklist</h2>
            <p className="mt-1 text-sm text-slate-400">Yes/no status only — no secret values are shown here.</p>
            {setupLoading ? (
              <p className="mt-4 flex items-center gap-2 text-sm text-slate-400"><Loader2 className="size-4 animate-spin" /> Checking…</p>
            ) : setupError ? (
              <p role="alert" className="mt-4 rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-sm text-rose-200">{setupError}</p>
            ) : (
              <ul className="mt-4 divide-y divide-white/[.06] rounded-2xl border border-white/10 bg-white/[0.03]">
                {(setup || []).map((row) => (
                  <li key={row.id} className="flex items-center justify-between gap-3 px-4 py-3">
                    <span className="min-w-0">
                      <span className="block text-sm text-slate-100">{row.label}</span>
                      {row.detail && <span className="block text-xs text-slate-500">{row.detail}</span>}
                    </span>
                    <span className={`shrink-0 rounded-full border px-2.5 py-1 text-[11px] font-bold ${row.ok === true ? 'border-emerald-300/30 bg-emerald-300/10 text-emerald-200' : row.ok === false ? 'border-rose-300/30 bg-rose-300/10 text-rose-200' : 'border-white/15 bg-white/[0.04] text-slate-400'}`}>
                      {row.ok === true ? 'Yes' : row.ok === false ? 'No' : 'Unknown'}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {canSetup && <StorageHealthCard />}
          </section>
        ) : (
          <>
            <div className="mt-6 print:hidden">
              <span className="relative block max-w-xl">
                <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
                <input
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Search the manual…"
                  aria-label="Search the manual"
                  className="h-12 w-full rounded-2xl border border-white/15 bg-white/[0.05] pl-10 pr-10 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-400/60"
                />
                {q && (
                  <button type="button" aria-label="Clear search" onClick={() => setQ('')} className="absolute right-1.5 top-1/2 flex size-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-400 hover:bg-white/10 hover:text-white">
                    <X className="size-4" />
                  </button>
                )}
              </span>
              {hits.length > 0 && (
                <ul className="mt-2 max-w-xl divide-y divide-white/[.06] rounded-2xl border border-white/10 bg-white/[0.03]" aria-label="Search results">
                  {hits.map((hit) => (
                    <li key={hit.slug}>
                      <button type="button" onClick={() => openSlug(hit.slug)} className="block w-full px-4 py-3 text-left hover:bg-white/[0.04]">
                        <span className="block text-sm font-semibold text-cyan-200">{hit.title}</span>
                        <span className="mt-0.5 block text-xs leading-5 text-slate-400">{hit.excerpt}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="mt-6 grid gap-8 lg:grid-cols-[280px_minmax(0,65ch)]">
              <aside className="print:hidden" aria-label="Manual table of contents">
                <nav className="flex gap-1.5 overflow-x-auto pb-2 lg:sticky lg:top-6 lg:flex-col lg:overflow-visible lg:pb-0">
                  {pages.map((p) => (
                    <button
                      key={p.slug}
                      type="button"
                      onClick={() => openSlug(p.slug)}
                      aria-current={p.slug === slug}
                      className={`inline-flex min-h-11 shrink-0 items-center rounded-xl px-3 text-left text-sm lg:w-full ${p.slug === slug ? 'bg-cyan-300/15 font-bold text-cyan-100 ring-1 ring-cyan-300/30' : 'text-slate-300 hover:bg-white/[0.04] hover:text-white'}`}
                    >
                      {p.title}
                    </button>
                  ))}
                  {pages.length === 0 && <p className="px-2 py-2 text-xs text-slate-500">Loading pages…</p>}
                </nav>
              </aside>

              <article className="min-w-0 print:max-w-none">
                {loading ? (
                  <p className="flex items-center gap-2 text-sm text-slate-400"><Loader2 className="size-4 animate-spin" /> Loading page…</p>
                ) : error ? (
                  <div role="alert" className="rounded-2xl border border-rose-400/25 bg-rose-500/10 px-4 py-3 text-sm leading-6 text-rose-200">
                    {error}{' '}
                    <button type="button" onClick={() => loadPage(slug)} className="font-bold underline">Retry</button>
                  </div>
                ) : (
                  <>
                    <h2 className="text-2xl font-bold text-white">{title}</h2>
                    {lastReviewed && <p className="mt-1 text-xs text-slate-500 print:hidden">Last reviewed {lastReviewed}</p>}
                    <div
                      className="mt-4 text-[16px] leading-[1.65] text-slate-200 [&_a]:text-cyan-300 [&_code]:rounded [&_code]:bg-white/10 [&_code]:px-1 [&_li]:my-1 [&_ol]:list-decimal [&_ul]:list-disc"
                      dangerouslySetInnerHTML={{ __html: html }}
                    />
                    <div className="mt-10 border-t border-white/10 pt-5 print:hidden">
                      {voted === null ? (
                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-sm text-slate-300">Was this helpful?</span>
                            <button type="button" onClick={() => vote(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-white/15 px-3 text-xs font-semibold text-slate-200 hover:border-emerald-300/40 hover:text-emerald-200">
                              <ThumbsUp className="size-4" /> Yes
                            </button>
                            <button type="button" onClick={() => setShowReason(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-white/15 px-3 text-xs font-semibold text-slate-200 hover:border-rose-300/40 hover:text-rose-200">
                              <ThumbsDown className="size-4" /> No
                            </button>
                          </div>
                          {showReason && (
                            <div className="mt-3 flex max-w-md flex-wrap items-center gap-2">
                              <input
                                value={reason}
                                onChange={(e) => setReason(e.target.value)}
                                placeholder="What was missing or unclear? (optional)"
                                aria-label="Reason (optional)"
                                className="h-11 min-w-0 flex-1 rounded-xl border border-white/10 bg-white/[0.04] px-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-400/60"
                              />
                              <button type="button" onClick={() => vote(false)} className="inline-flex min-h-11 items-center rounded-xl bg-cyan-300 px-3 text-xs font-bold text-slate-950 hover:bg-cyan-200">
                                Send feedback
                              </button>
                            </div>
                          )}
                        </div>
                      ) : (
                        <p role="status" className="flex items-center gap-2 text-sm text-emerald-300"><Check className="size-4" /> Thanks for your feedback.</p>
                      )}
                    </div>
                  </>
                )}
              </article>
            </div>
          </>
        )}
      </div>
    </main>
  )
}
