'use client'

import { useCallback, useEffect, useState } from 'react'
import { BookOpen, Check, Search, ThumbsDown, ThumbsUp, X } from 'lucide-react'

type IndexPage = { slug: string; title: string; lastReviewed: string; excerpt: string }

export function ManualDrawer({ open, initialSlug, onClose }: { open: boolean; initialSlug: string; onClose: () => void }) {
  const [pages, setPages] = useState<IndexPage[]>([])
  const [slug, setSlug] = useState(initialSlug)
  const [html, setHtml] = useState('')
  const [title, setTitle] = useState('')
  const [lastReviewed, setLastReviewed] = useState('')
  const [q, setQ] = useState('')
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [voted, setVoted] = useState<boolean | null>(null)

  useEffect(() => { if (open) setSlug(initialSlug) }, [open, initialSlug])

  useEffect(() => {
    if (!open) return
    fetch('/api/manual')
      .then((r) => (r.ok ? r.json() : { pages: [] }))
      .then((d) => setPages(Array.isArray(d.pages) ? d.pages : []))
      .catch(() => setPages([]))
  }, [open])

  const loadPage = useCallback(async (target: string) => {
    setLoading(true)
    setError('')
    setVoted(null)
    try {
      const response = await fetch(`/api/manual/page?slug=${encodeURIComponent(target)}`)
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Page not found.')
      setHtml(data.html || '')
      setTitle(data.title || target)
      setLastReviewed(data.lastReviewed || '')
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Could not load this page.')
      setHtml('')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (open && slug) loadPage(slug)
  }, [open, slug, loadPage])

  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose() }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  if (!open) return null

  const visible = q.trim()
    ? pages.filter((p) => `${p.title} ${p.excerpt}`.toLowerCase().includes(q.trim().toLowerCase()))
    : pages

  const vote = async (helpful: boolean) => {
    setVoted(helpful)
    try {
      await fetch('/api/manual/feedback', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ slug, helpful }),
      })
    } catch {}
  }

  return (
    <div className="fixed inset-0 z-[80]" role="dialog" aria-modal="true" aria-label="Help manual">
      <button aria-label="Close help" onClick={onClose} className="absolute inset-0 cursor-default bg-[#02060D]/70 backdrop-blur-sm" />
      <aside className="absolute inset-y-0 right-0 flex w-full max-w-xl flex-col border-l border-white/15 bg-[#080E19] shadow-2xl shadow-black/60">
        <header className="flex items-center gap-3 border-b border-white/10 px-4 py-3">
          <span className="flex size-9 items-center justify-center rounded-full bg-cyan-400/15 text-cyan-200 ring-1 ring-cyan-300/30"><BookOpen className="size-5" /></span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-white">Help manual</p>
            <p className="truncate text-[11px] text-slate-400">{title || 'Gemini Nexus guide'}</p>
          </div>
          <a href={`/dashboard/help?slug=${encodeURIComponent(slug)}`} className="inline-flex min-h-11 items-center rounded-xl border border-white/15 px-3 text-xs font-semibold text-slate-200 hover:border-cyan-300/40 hover:text-cyan-100">
            Full help center
          </a>
          <button type="button" onClick={onClose} aria-label="Close help" className="flex size-11 items-center justify-center rounded-xl text-slate-400 hover:bg-white/5 hover:text-white"><X className="size-5" /></button>
        </header>

        <div className="border-b border-white/10 px-4 py-3">
          <span className="relative block">
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
            <input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Search the manual…"
              aria-label="Search the manual"
              className="h-11 w-full rounded-xl border border-white/10 bg-white/[0.04] pl-9 pr-3 text-sm text-white outline-none placeholder:text-slate-500 focus:border-cyan-400/60"
            />
          </span>
          <nav className="mt-2 flex gap-1.5 overflow-x-auto pb-1" aria-label="Manual pages">
            {visible.map((p) => (
              <button
                key={p.slug}
                type="button"
                onClick={() => setSlug(p.slug)}
                aria-current={p.slug === slug}
                className={`inline-flex min-h-11 shrink-0 items-center rounded-full border px-3 text-xs font-semibold ${p.slug === slug ? 'border-cyan-300/50 bg-cyan-300/15 text-cyan-100' : 'border-white/10 bg-white/[0.03] text-slate-300 hover:border-cyan-300/30'}`}
              >
                {p.title}
              </button>
            ))}
            {visible.length === 0 && <span className="px-1 py-2 text-xs text-slate-500">No pages match.</span>}
          </nav>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-4">
          {loading ? (
            <p className="text-sm text-slate-500">Loading…</p>
          ) : error ? (
            <div role="alert" className="rounded-xl border border-rose-400/25 bg-rose-500/10 px-3 py-2 text-sm leading-6 text-rose-200">
              {error}{' '}
              <button type="button" onClick={() => loadPage(slug)} className="font-bold underline">Retry</button>
            </div>
          ) : (
            <>
              <h2 className="text-xl font-bold text-white">{title}</h2>
              {lastReviewed && <p className="mt-1 text-[11px] text-slate-500">Last reviewed {lastReviewed}</p>}
              <article
                className="mt-3 text-[16px] leading-[1.65] text-slate-200 [&_a]:text-cyan-300 [&_code]:rounded [&_code]:bg-white/10 [&_code]:px-1 [&_li]:my-1 [&_ol]:list-decimal [&_ul]:list-disc"
                dangerouslySetInnerHTML={{ __html: html }}
              />
              <div className="mt-8 border-t border-white/10 pt-4">
                {voted === null ? (
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm text-slate-300">Was this helpful?</span>
                    <button type="button" onClick={() => vote(true)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-white/15 px-3 text-xs font-semibold text-slate-200 hover:border-emerald-300/40 hover:text-emerald-200">
                      <ThumbsUp className="size-4" /> Yes
                    </button>
                    <button type="button" onClick={() => vote(false)} className="inline-flex min-h-11 items-center gap-1.5 rounded-xl border border-white/15 px-3 text-xs font-semibold text-slate-200 hover:border-rose-300/40 hover:text-rose-200">
                      <ThumbsDown className="size-4" /> No
                    </button>
                  </div>
                ) : (
                  <p role="status" className="flex items-center gap-2 text-sm text-emerald-300"><Check className="size-4" /> Thanks for your feedback.</p>
                )}
              </div>
            </>
          )}
        </div>
      </aside>
    </div>
  )
}
