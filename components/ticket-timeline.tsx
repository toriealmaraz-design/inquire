'use client'

import { useState } from 'react'
import { Check, Copy, Link2, MessageCircle, RotateCcw, ShieldCheck } from 'lucide-react'
import { MAX_REVISIONS } from '@/components/intake/trust-terms'

const STEPS = ['Received', 'Quoted', 'In progress', 'Review', 'Delivered']

function stageOf(status: string): number {
  const value = status.toLowerCase()
  if (value.includes('paid') || value.includes('complete') || value.includes('delivered')) return 4
  if (value.includes('review') || value.includes('quality') || value.includes('check')) return 3
  if (value.includes('progress') || value.includes('assigned') || value.includes('working')) return 2
  if (value.includes('quote') && !value.includes('pending')) return 1
  return 0
}

/** Animated five-stage status rail with ticket/share actions and the client delivery gate. */
export function TicketTimeline({
  status,
  createdAt,
  ticketId,
  revisionCount = 0,
  clientSignoffAt = null,
  commissionStatus = 'PENDING',
}: {
  status: string
  createdAt: string
  ticketId: string
  revisionCount?: number
  clientSignoffAt?: string | null
  commissionStatus?: 'PENDING' | 'AVAILABLE'
}) {
  const stage = stageOf(status)
  const [copied, setCopied] = useState<'ticket' | 'link' | ''>('')
  const [contact, setContact] = useState('')
  const [revisions, setRevisions] = useState(Math.min(MAX_REVISIONS, Math.max(0, revisionCount)))
  const [signedAt, setSignedAt] = useState<string | null>(clientSignoffAt ? String(clientSignoffAt) : null)
  const [commission, setCommission] = useState<'PENDING' | 'AVAILABLE'>(commissionStatus === 'AVAILABLE' ? 'AVAILABLE' : 'PENDING')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  const delivered = /delivered|complete|paid/i.test(status)
  const signedOff = Boolean(signedAt) || commission === 'AVAILABLE'
  const chatHref = `/chat?ticket=${encodeURIComponent(ticketId)}`

  const copy = async (kind: 'ticket' | 'link') => {
    const text = kind === 'ticket' ? ticketId : `${window.location.origin}/track?id=${encodeURIComponent(ticketId)}`
    try {
      await navigator.clipboard.writeText(text)
      setCopied(kind)
      window.setTimeout(() => setCopied(''), 1800)
    } catch {
      setCopied('')
    }
  }

  const post = async (action: 'signoff' | 'revision') => {
    if (busy) return
    if (!contact.trim()) {
      setError('Enter the phone number or email you used when you submitted this brief.')
      return
    }
    setBusy(true)
    setError('')
    try {
      const res = await fetch('/api/ticket/signoff', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ticketId, contact: contact.trim(), action }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(data.error || 'Could not update this ticket.')
      if (action === 'revision') {
        setRevisions(Math.min(MAX_REVISIONS, Math.max(0, Number(data.revisionCount ?? revisions))))
      } else {
        setSignedAt(data.clientSignoffAt || new Date().toISOString())
        setCommission(data.commissionStatus === 'AVAILABLE' ? 'AVAILABLE' : 'PENDING')
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update this ticket.')
    } finally {
      setBusy(false)
    }
  }

  const submitted = new Date(createdAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })
  const confirmed = signedAt ? new Date(signedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' }) : ''

  return (
    <div className="mt-8">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" onClick={() => copy('ticket')} className="portal-focus flex items-center gap-1.5 rounded-full border border-[rgba(120,208,237,0.22)] bg-white/[.03] px-3 py-1.5 text-[11px] font-bold text-[#C9DFE8] transition hover:border-[var(--c3)]/40 hover:text-[var(--c4)]">
          {copied === 'ticket' ? <Check className="size-3.5 text-emerald-300" /> : <Copy className="size-3.5" />}
          {copied === 'ticket' ? 'Ticket copied' : 'Copy ticket'}
        </button>
        <button type="button" onClick={() => copy('link')} className="portal-focus flex items-center gap-1.5 rounded-full border border-[rgba(120,208,237,0.22)] bg-white/[.03] px-3 py-1.5 text-[11px] font-bold text-[#C9DFE8] transition hover:border-[var(--c3)]/40 hover:text-[var(--c4)]">
          {copied === 'link' ? <Check className="size-3.5 text-emerald-300" /> : <Link2 className="size-3.5" />}
          {copied === 'link' ? 'Link copied' : 'Copy tracking link'}
        </button>
        <a href={chatHref} className="portal-focus flex items-center gap-1.5 rounded-full border border-emerald-300/30 bg-emerald-300/10 px-3 py-1.5 text-[11px] font-bold text-emerald-200 transition hover:border-emerald-300/60">
          <MessageCircle className="size-3.5" /> Chat with us
        </a>
        <span className="text-[11px] text-[#C9DFE8]" aria-live="polite">{copied ? 'Ready to paste anywhere.' : ''}</span>
      </div>

      <ol className="relative mt-7 space-y-4 before:absolute before:bottom-4 before:left-[11px] before:top-3 before:w-px before:bg-white/10">
        {STEPS.map((label, index) => {
          const done = index < stage
          const current = index === stage
          return (
            <li key={label} className="relative flex items-start gap-4">
              <span className={`relative z-10 flex size-6 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold ${done ? 'border-emerald-300/50 bg-emerald-300/15 text-emerald-200' : current ? 'border-[var(--c3)]/70 bg-[var(--c3)]/15 text-[var(--ice)] shadow-[0_0_18px_rgba(0,240,255,0.35)]' : 'border-white/10 bg-[#0A3D4E] text-[#C9DFE8]'}`}>
                {done ? <Check className="size-3" /> : index + 1}
              </span>
              <div className="min-w-0 pt-0.5">
                <p className={`text-sm ${done ? 'text-emerald-200' : current ? 'font-bold text-[var(--ice)]' : 'text-[#C9DFE8]'}`}>
                  {label}
                  {current && <span className="ml-2 rounded-full border border-[rgba(120,208,237,0.22)] bg-[var(--c3)]/10 px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider text-[var(--c4)]">Current</span>}
                </p>
                {index === 0 && <p className="mt-0.5 text-[11px] text-[#C9DFE8]">Submitted {submitted}</p>}
              </div>
            </li>
          )
        })}
      </ol>

      <div className="mt-7 grid gap-2 sm:grid-cols-2">
        <div className="rounded-2xl border border-[rgba(120,208,237,0.22)] bg-white/[.03] p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-[.14em] text-[#C9DFE8]">Revision rounds used</p>
          <p className="mt-1 text-sm font-bold text-[var(--ice)]">{revisions} of {MAX_REVISIONS} permitted</p>
          <p className="mt-1 text-[10px] leading-4 text-[#C9DFE8]">Hard limit of {MAX_REVISIONS} revision rounds. Further changes need a new scope and quote.</p>
          <div className="mt-2 flex gap-1" aria-hidden="true">
            {Array.from({ length: MAX_REVISIONS }, (_, index) => <span key={index} className={`h-1 w-6 rounded-full ${index < revisions ? 'bg-[var(--c3)] shadow-[0_0_8px_rgba(0,240,255,0.4)]' : 'bg-white/10'}`} />)}
          </div>
        </div>
        <div className="rounded-2xl border border-[rgba(120,208,237,0.22)] bg-white/[.03] p-3.5">
          <p className="text-[10px] font-bold uppercase tracking-[.14em] text-[#C9DFE8]">Commission</p>
          <p className={`mt-1 text-sm font-bold ${signedOff ? 'text-emerald-200' : 'text-amber-200'}`}>{signedOff ? 'Available' : 'Pending sign-off'}</p>
          <p className="mt-1 text-[10px] text-[#C9DFE8]">{signedOff ? `Confirmed ${confirmed}` : 'Confirm delivery to release payment'}</p>
        </div>
      </div>

      {delivered && (
        <section className="mt-4 rounded-2xl border border-[rgba(120,208,237,0.22)] bg-[var(--c3)]/[.04] p-4">
          {signedOff ? (
            <p role="status" className="flex items-start gap-2 text-xs leading-5 text-emerald-100">
              <ShieldCheck className="mt-0.5 size-4 shrink-0 text-emerald-300" />
              Delivery confirmed{confirmed ? ` on ${confirmed}` : ''}. The commission is now AVAILABLE. Need anything else? <a href={chatHref} className="font-bold text-[var(--c4)] underline">Chat with us</a>.
            </p>
          ) : (
            <>
              <p className="text-xs font-bold uppercase tracking-[.16em] text-[var(--c4)]">Confirm delivery and release commission</p>
              <p className="mt-1 text-[11px] leading-5 text-[#C9DFE8]">Use the phone number or email from your brief. You can request up to {MAX_REVISIONS} scoped revisions before signing off.</p>
              <label htmlFor="signoff-contact" className="mt-3 block text-[11px] font-semibold text-[var(--ice)]">Your contact from the brief</label>
              <input id="signoff-contact" value={contact} onChange={(event) => setContact(event.target.value)} placeholder="For example, 024 000 0000 or you@email.com" className="portal-input mt-1.5 h-11 w-full px-3 text-sm" />
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" disabled={busy || !contact.trim()} onClick={() => post('signoff')} className="portal-focus flex items-center gap-1.5 rounded-xl bg-[var(--c3)] px-4 py-2.5 text-xs font-bold text-[var(--ink)] transition hover:bg-[color-mix(in_srgb,var(--c3)_80%,white)] disabled:opacity-50">
                  <Check className="size-3.5" /> {busy ? 'Updating now' : 'Confirm delivery and release commission'}
                </button>
                <button type="button" disabled={busy || !contact.trim() || revisions >= MAX_REVISIONS} onClick={() => post('revision')} className="portal-focus flex items-center gap-1.5 rounded-xl border border-[rgba(120,208,237,0.22)] bg-[var(--c3)]/10 px-4 py-2.5 text-xs font-bold text-[var(--ice)] transition hover:border-[var(--c3)]/60 disabled:opacity-40">
                  <RotateCcw className="size-3.5" /> Request a revision ({revisions} of {MAX_REVISIONS})
                </button>
              </div>
              {revisions >= MAX_REVISIONS && <p className="mt-2 text-[11px] text-amber-200">Revision limit reached ({MAX_REVISIONS} of {MAX_REVISIONS}). Chat with us for anything else.</p>}
              {error && <p role="alert" className="mt-2 text-[11px] text-rose-300">{error}</p>}
            </>
          )}
        </section>
      )}
    </div>
  )
}

export default TicketTimeline
