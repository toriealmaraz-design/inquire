'use client'

import { useEffect, useMemo, useState } from 'react'
import { Check, Copy, Link2 } from 'lucide-react'
import { input, label, panel, secondaryButton } from '@/components/admin/ui'
import { buildTrackedLink } from '@/lib/growth-core'

const PAGES = [
  { value: '/intake', label: 'Intake form' },
  { value: '/', label: 'Home page' },
  { value: '/workflow', label: 'How it works' },
  { value: '/faq', label: 'Frequently asked questions' },
]

/**
 * Admin campaign link builder (Stage G): creates tracked links whose
 * parameters are captured by the growth tracker and stored on the submitted
 * brief, so the growth report can attribute views through to revenue.
 */
export function CampaignLinkBuilder() {
  const [origin, setOrigin] = useState('https://gemini-nexus.com')
  const [page, setPage] = useState('/intake')
  const [source, setSource] = useState('')
  const [medium, setMedium] = useState('')
  const [campaign, setCampaign] = useState('')
  const [content, setContent] = useState('')
  const [track, setTrack] = useState('')
  const [copied, setCopied] = useState(false)

  useEffect(() => setOrigin(window.location.origin), [])

  const link = useMemo(
    () => buildTrackedLink(origin, page, { source, medium, campaign, content }, track ? { track } : undefined),
    [origin, page, source, medium, campaign, content, track],
  )

  const copyLink = async () => {
    try {
      await navigator.clipboard.writeText(link)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('Copy this link:', link)
    }
  }

  return (
    <section className={`${panel} p-5`} aria-labelledby="campaign-link-builder-title">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h3 id="campaign-link-builder-title" className="flex items-center gap-2 text-base font-bold text-white">
            <Link2 className="size-4 text-cyan-300" /> Campaign link builder
          </h3>
          <p className="mt-1 max-w-2xl text-xs leading-5 text-slate-400">
            Build a tracked link for a post, advert or partner page. Opens with these labels land in the growth funnel
            and on any brief the visitor submits within 30 days.
          </p>
        </div>
        <button type="button" onClick={copyLink} className={`${secondaryButton} min-h-11`}>
          {copied ? <><Check className="size-4 text-emerald-300" /> Link copied</> : <><Copy className="size-4" /> Copy link</>}
        </button>
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        <label>
          <span className={label}>Landing page</span>
          <select value={page} onChange={(e) => setPage(e.target.value)} className={`${input} mt-1 min-h-11`}>
            {PAGES.map((p) => <option key={p.value} value={p.value}>{p.label}</option>)}
          </select>
        </label>
        <label>
          <span className={label}>Source</span>
          <input value={source} onChange={(e) => setSource(e.target.value)} placeholder="tiktok, instagram, alumni group…" maxLength={80} className={`${input} mt-1 min-h-11`} />
        </label>
        <label>
          <span className={label}>Medium</span>
          <input value={medium} onChange={(e) => setMedium(e.target.value)} placeholder="paid post, story, flyer…" maxLength={40} className={`${input} mt-1 min-h-11`} />
        </label>
        <label>
          <span className={label}>Campaign</span>
          <input value={campaign} onChange={(e) => setCampaign(e.target.value)} placeholder="exam-season-2026…" maxLength={120} className={`${input} mt-1 min-h-11`} />
        </label>
        <label>
          <span className={label}>Content (optional)</span>
          <input value={content} onChange={(e) => setContent(e.target.value)} placeholder="video variant, design A…" maxLength={80} className={`${input} mt-1 min-h-11`} />
        </label>
        <label>
          <span className={label}>Service track (intake only)</span>
          <select value={track} onChange={(e) => setTrack(e.target.value)} disabled={!page.startsWith('/intake')} className={`${input} mt-1 min-h-11 disabled:opacity-50`}>
            <option value="">Any service</option>
            <option value="academic">Academic and research</option>
            <option value="media">Presentations and visuals</option>
            <option value="systems">Software and technical</option>
          </select>
        </label>
      </div>

      <p className="mt-4 break-all rounded-xl border border-white/10 bg-white/[0.04] px-3 py-2 font-mono text-xs leading-5 text-cyan-100" aria-live="polite">
        {link}
      </p>
    </section>
  )
}
