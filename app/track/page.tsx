'use client'
import { AnimatedHeading } from '@/components/visual/animated-heading'

import { useRef, useState, useEffect } from 'react'
import { ArrowLeft, Search, Loader2, AlertCircle } from 'lucide-react'
import { BrandLogo } from '@/components/branding'
import { SiteFooter } from '@/components/site-footer'
import { TicketTimeline } from '@/components/ticket-timeline'
import { PostDeliveryRating } from '@/components/track/post-delivery-rating'
import { DeliveryManifest } from '@/components/track/delivery-manifest'
import { ScopeBoundary } from '@/components/intake/scope-boundary'
import { completionWindow } from '@/components/intake/trust-terms'
import { idempotencyHeaders, newIdempotencyKey } from '@/lib/idempotency-key'
import { useToast } from '@/components/toast'

type Result =
  | {
      found: true
      ticketId: string
      serviceType: string
      title: string
      status: string
      createdAt: string
      revisionCount?: number
      maxRevisions?: number
      clientSignoffAt?: string | null
      commissionStatus?: 'PENDING' | 'AVAILABLE'
      delivered?: boolean
      scope?: string | null
      urgency?: string | null
      scopeSummary?: string[]
      fileUrls?: string | null
      completionWindow?: string
      handoffNote?: string | null
      handoffAt?: string | null
      qaSignedOffAt?: string | null
      deliverables?: Array<{ id: number; name: string; sizeBytes: number; kind: string; versionRound: number }>
      priceGhs?: number | null
      paidGhs?: number
      remainingGhs?: number | null
      paymentStatus?: string | null
    }
  | { found: false; ticketId: string }

export default function TrackPage() {
  const toast = useToast()
  const [ticket, setTicket] = useState('')
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const [payContact, setPayContact] = useState('')
  const [payBusy, setPayBusy] = useState(false)
  const [payError, setPayError] = useState('')
  const [payReturn, setPayReturn] = useState<{ status: string; amountGhs?: number; timedOut?: boolean } | null>(null)
  const payKeyRef = useRef(newIdempotencyKey())
  const [error, setError] = useState('')

  const lookup = async (e: React.FormEvent) => {
    e.preventDefault()
    const id = ticket.trim()
    if (!id || busy) return
    await run(id)
  }
  const run = async (id: string) => {
    setBusy(true)
    setError('')
    setResult(null)
    try {
      const res = await fetch(`/api/ticket?id=${encodeURIComponent(id)}`)
      const d = await res.json().catch(() => null)
      if (!res.ok) {
        const friendly = { message: 'Please enter a valid ticket number.', reference: undefined }
        setError(d.error || 'Please enter a valid ticket number.')
        toast.showError(friendly.message, { reference: friendly.reference, retryLabel: 'Try again', onRetry: () => { void run(id) } })
        return
      }
      setResult(d)
    } catch {
      const fallback = 'Could not load that ticket just now.'
      setError(fallback)
      toast.showError(fallback, { retryLabel: 'Try again', onRetry: () => { void run(id) } })
    } finally {
      setBusy(false)
    }
  }

  // Auto-look-up when arriving from a link like /track?id=AC-2610-001
  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const id = params.get('id')
    if (id) { setTicket(id.toUpperCase()); run(id) }
    // Paystack return: the webhook is the source of truth, so poll the
    // read-only status endpoint for up to 2 minutes while it says pending.
    const reference = params.get('reference')
    if (params.get('payment') === 'return' && reference) {
      let cancelled = false
      const poll = async () => {
        const deadline = Date.now() + 120_000
        for (;;) {
          try {
            const r = await fetch(`/api/payments/paystack/status?reference=${encodeURIComponent(reference)}`)
            const d = r.ok ? await r.json().catch(() => null) : null
            if (!cancelled && d?.status) {
              setPayReturn({ status: d.status, amountGhs: d.amountGhs })
              if (d.status !== 'pending') break
            }
          } catch {}
          if (cancelled) break
          if (Date.now() >= deadline) {
            if (!cancelled) setPayReturn((prev) => (prev?.status === 'pending' ? { ...prev, timedOut: true } : prev || { status: 'pending', timedOut: true }))
            break
          }
          await new Promise((resolve) => setTimeout(resolve, 3000))
        }
      }
      void poll()
      return () => { cancelled = true }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const field = 'h-12 w-full rounded-2xl border border-[rgba(120,208,237,0.22)] bg-[var(--c1)]/50 px-4 text-sm text-[var(--ice)] outline-none placeholder:text-[#C9DFE8] focus:border-[var(--c3)]/60'

  return (
    <main className="portal-page flex min-h-screen flex-col overflow-x-hidden text-[var(--ice)]">
      <div className="pointer-events-none fixed inset-0 -z-0 overflow-hidden">
        <div className="absolute -left-24 top-24 size-96 rounded-full bg-[var(--c3)]/10 blur-[110px]" />
        <div className="absolute right-0 top-0 size-[34rem] rounded-full bg-[var(--c3)]/5 blur-[140px]" />
      </div>
      <header className="sticky top-0 z-30 border-b border-[rgba(120,208,237,0.22)] bg-[var(--c1)]/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 lg:px-8">
          <a href="/" className="flex items-center gap-3">
            <BrandLogo width={40} height={40} className="size-10 rounded-xl object-cover" />
            <span><strong className="block text-sm tracking-tight text-[var(--ice)]">Gemini Nexus</strong><small className="block text-[10px] uppercase tracking-[.2em] text-[#C9DFE8]">Track your order</small></span>
          </a>
          <a href="/" className="flex items-center gap-2 rounded-xl border border-[rgba(120,208,237,0.22)] px-3 py-2 text-xs text-[#C9DFE8] transition hover:border-[var(--c3)]/40 hover:text-[var(--c4)]"><ArrowLeft className="size-4" /> Home</a>
        </div>
      </header>

      <section className="relative z-10 mx-auto w-full max-w-2xl flex-1 px-5 py-14 lg:px-8">
        <AnimatedHeading as="h1" className="text-4xl font-bold tracking-[-.04em] text-[var(--ice)] sm:text-5xl">Track your order</AnimatedHeading>
        <p className="mt-4 max-w-xl text-base leading-7 text-[#C9DFE8]">Enter the ticket number from your brief confirmation (for example <span className="font-mono text-[var(--c4)]">AC-2610-001</span>) to see its current status.</p>

        <form onSubmit={lookup} className="mt-8 flex flex-col gap-3 sm:flex-row">
          <input value={ticket} onChange={(e) => setTicket(e.target.value.toUpperCase())} placeholder="Enter your ticket number" aria-label="Ticket number" className={`${field} font-mono sm:flex-1`} />
          <button type="submit" disabled={busy || !ticket.trim()} className="flex h-12 items-center justify-center gap-2 rounded-2xl bg-[var(--c3)] px-6 text-sm font-bold text-[var(--ink)] transition hover:bg-[color-mix(in_srgb,var(--c3)_80%,white)] disabled:opacity-50">
            {busy ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />} Track
          </button>
        </form>

        {error && <p role="alert" className="mt-4 flex items-center gap-2 text-sm text-rose-300"><AlertCircle className="size-4" /> {error}</p>}

        {result && !result.found && (
          <div className="mt-8 rounded-3xl border border-[rgba(120,208,237,0.22)] bg-[rgba(15,23,42,0.72)] p-6 text-center backdrop-blur-2xl">
            <p className="text-sm text-[#C9DFE8]">We couldn&rsquo;t find <span className="font-mono text-[var(--c4)]">{result.ticketId}</span>. Check the number, or <a href="/chat" className="text-[var(--c4)] underline">ask us in Live Chat</a>.</p>
          </div>
        )}

        {result && result.found && (
          <div className="mt-8 rounded-[2rem] border border-[rgba(120,208,237,0.22)] bg-[rgba(15,23,42,0.72)] p-6 shadow-2xl shadow-black/20 backdrop-blur-2xl">
            <div className="flex items-start justify-between gap-4">
              <div className="min-w-0">
                <p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--c4)]">{result.ticketId}</p>
                <AnimatedHeading as="h2" className="mt-1 break-words text-lg font-semibold text-[var(--ice)]">{result.title}</AnimatedHeading>
                <p className="text-sm text-[#C9DFE8]">{result.serviceType}</p>
              </div>
              <span className="shrink-0 rounded-full border border-[rgba(120,208,237,0.22)] bg-[var(--c1)]/70 px-3 py-1 text-xs font-bold text-[var(--ice)]">{result.status}</span>
            </div>

            <ScopeBoundary
              items={result.scopeSummary ?? []}
              completionWindow={result.completionWindow ?? completionWindow(result.urgency)}
            />

            <TicketTimeline
              key={result.ticketId}
              status={result.status}
              createdAt={result.createdAt}
              ticketId={result.ticketId}
              revisionCount={result.revisionCount}
              clientSignoffAt={result.clientSignoffAt}
              commissionStatus={result.commissionStatus}
            />

            {result.paymentStatus === 'pending' && (
              <p role="status" className="mt-4 rounded-2xl border border-amber-300/30 bg-amber-300/10 px-4 py-3 text-sm text-amber-100">
                Payment pending — we’re confirming your payment with Paystack. Please don’t pay again.
              </p>
            )}
            {result.paymentStatus === 'failed' && (
              <p role="alert" className="mt-4 rounded-2xl border border-rose-300/30 bg-rose-300/10 px-4 py-3 text-sm text-rose-100">
                The last payment attempt didn’t complete. You can try again below — you won’t be charged twice for a paid ticket.
              </p>
            )}

            {payReturn && (
              <p role="status" className="mt-6 rounded-3xl border border-cyan-300/30 bg-cyan-300/10 px-5 py-4 text-sm text-cyan-100">
                {payReturn.status === 'paid'
                  ? `Payment confirmed${payReturn.amountGhs ? ` — GHS ${payReturn.amountGhs}` : ''}. Thank you!`
                  : payReturn.status === 'pending'
                    ? (payReturn.timedOut
                      ? 'We’re confirming your payment, check back on your tracking page'
                      : 'Payment pending — we’re confirming your payment. Please don’t pay again.')
                    : `Payment status: ${payReturn.status}. If you were charged, chat with us and we’ll sort it out.`}
              </p>
            )}

            {result.priceGhs != null && (result.remainingGhs ?? 0) > 0 && (
              <section aria-label="Pay for this ticket" className="mt-6 rounded-3xl border border-[rgba(120,208,237,0.22)] bg-[rgba(15,23,42,0.72)] p-5 sm:p-6">
                <p className="text-[11px] font-bold uppercase tracking-[.16em] text-[var(--c4)]">Pay securely with Paystack</p>
                <p className="mt-2 text-sm text-[#C9DFE8]">
                  Balance due: <span className="font-semibold text-[var(--ice)]">GHS {(result.remainingGhs ?? result.priceGhs).toLocaleString()}</span>
                  {result.priceGhs != null && (result.paidGhs ?? 0) > 0 ? ` of GHS ${result.priceGhs.toLocaleString()}` : ''} · Card or Mobile Money.
                </p>
                <form
                  className="mt-3 flex flex-col gap-2 sm:flex-row"
                  onSubmit={async (e) => {
                    e.preventDefault()
                    setPayBusy(true)
                    setPayError('')
                    try {
                      const res = await fetch('/api/payments/paystack/initialize', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', ...idempotencyHeaders(payKeyRef.current) },
                        body: JSON.stringify({ ticketId: result.ticketId, contact: payContact }),
                      })
                      const data = await res.json().catch(() => ({}))
                      if (!res.ok) throw new Error(data.error || 'Could not start the payment. Please try again.')
                      window.location.href = data.authorizationUrl
                    } catch (caught) {
                      setPayError(caught instanceof Error ? caught.message : 'Could not start the payment.')
                      setPayBusy(false)
                    }
                  }}
                >
                  <input value={payContact} onChange={(e) => { setPayContact(e.target.value); payKeyRef.current = newIdempotencyKey() }} placeholder="Phone or email from your brief" aria-label="Phone or email from your brief" className="h-12 flex-1 rounded-2xl border border-[rgba(120,208,237,0.22)] bg-[var(--c1)]/50 px-4 text-sm text-[var(--ice)] outline-none placeholder:text-[#C9DFE8]/70 focus:border-[var(--c3)]/60" />
                  <button type="submit" disabled={payBusy || !payContact.trim()} className="flex h-12 items-center justify-center rounded-2xl bg-[var(--c3)] px-6 text-sm font-bold text-[var(--ink)] transition hover:bg-[color-mix(in_srgb,var(--c3)_80%,white)] disabled:opacity-50">
                    {payBusy ? 'Starting…' : 'Pay now'}
                  </button>
                </form>
                {payError && <p role="alert" className="mt-2 text-xs text-rose-300">{payError}</p>}
                <p className="mt-2 text-[11px] text-[#C9DFE8]">Payment opens once your quote is accepted. Please pay only the amount shown here.</p>
              </section>
            )}

            <DeliveryManifest
              ticketId={result.ticketId}
              deliverables={result.deliverables ?? []}
              scopeSummary={result.scopeSummary ?? []}
              fileUrls={result.fileUrls ?? null}
              revisionCount={result.revisionCount ?? 0}
              maxRevisions={result.maxRevisions ?? 2}
              handoffNote={result.handoffNote ?? null}
              handoffAt={result.handoffAt ?? null}
              qaSignedOffAt={result.qaSignedOffAt ?? null}
              delivered={result.delivered ?? /delivered|complete|paid/i.test(result.status)}
            />

            {(result.delivered ?? /delivered|complete|paid/i.test(result.status)) && <PostDeliveryRating ticketId={result.ticketId} />}

            <p className="mt-6 border-t border-[rgba(120,208,237,0.22)] pt-4 text-xs text-[#C9DFE8]">Submitted {new Date(result.createdAt).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' })} (GMT) · For details or changes, <a href={`/chat?ticket=${encodeURIComponent(result.ticketId)}`} className="text-[var(--c4)] underline">continue in Live Chat</a>.</p>
          </div>
        )}
      </section>
      <SiteFooter />
    </main>
  )
}
