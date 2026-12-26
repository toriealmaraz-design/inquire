'use client'
import { AnimatedHeading } from '@/components/visual/animated-heading'

import { useRef, useState, useEffect } from 'react'
import { ArrowLeft, Search, Loader2, AlertCircle, ShieldCheck, CreditCard, CheckCircle2, Clock3, Receipt, ExternalLink } from 'lucide-react'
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

function statusTone(status: string) {
  const s = status.toLowerCase()
  if (/paid|delivered|complete|approved/.test(s)) return 'border-emerald-300/25 bg-emerald-300/10 text-emerald-100'
  if (/cancel|fail|reject/.test(s)) return 'border-rose-300/25 bg-rose-300/10 text-rose-100'
  if (/pending|quoted|review|progress|assigned|revision|change/.test(s)) return 'border-[rgba(120,208,237,0.28)] bg-[rgba(52,184,229,0.12)] text-[var(--ice)]'
  return 'border-[rgba(120,208,237,0.22)] bg-[var(--c1)]/70 text-[var(--ice)]'
}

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
  const resultRef = useRef<HTMLDivElement | null>(null)

  const run = async (id: string) => {
    setBusy(true)
    setError('')
    setResult(null)
    try {
      const res = await fetch(`/api/ticket?id=${encodeURIComponent(id)}`)
      const d = await res.json().catch(() => null)
      if (!res.ok) {
        const msg = d?.error || 'Please enter a valid ticket number.'
        setError(msg)
        toast.showError(msg, { retryLabel: 'Try again', onRetry: () => { void run(id) } })
        return
      }
      setResult(d)
      setTimeout(() => resultRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 50)
    } catch {
      const fallback = 'Could not load that ticket just now.'
      setError(fallback)
      toast.showError(fallback, { retryLabel: 'Try again', onRetry: () => { void run(id) } })
    } finally {
      setBusy(false)
    }
  }

  const lookup = async (e: React.FormEvent) => {
    e.preventDefault()
    const id = ticket.trim()
    if (!id || busy) return
    await run(id)
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const id = params.get('id')
    if (id) { setTicket(id.toUpperCase()); void run(id) }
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

  const found = result && result.found ? result : null
  const remaining = found ? (found.remainingGhs ?? (found.priceGhs != null ? Math.max(0, found.priceGhs - (found.paidGhs ?? 0)) : null)) : null
  const canPay = !!found && found.priceGhs != null && (remaining ?? 0) > 0
  const fullyPaid = !!found && found.priceGhs != null && (remaining ?? 0) <= 0

  return (
    <main className="portal-page flex min-h-screen flex-col overflow-x-hidden text-[var(--ice)]">
      <div className="pointer-events-none fixed inset-0 -z-0 overflow-hidden">
        <div className="absolute -left-24 top-24 size-96 rounded-full bg-[var(--c3)]/10 blur-[110px]" />
        <div className="absolute right-0 top-0 size-[34rem] rounded-full bg-[var(--c3)]/5 blur-[140px]" />
      </div>

      <header className="sticky top-0 z-30 border-b border-[rgba(120,208,237,0.22)] bg-[var(--c1)]/85 backdrop-blur-xl">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-5 py-4 lg:px-8">
          <a href="/" className="flex items-center gap-3">
            <BrandLogo width={40} height={40} className="size-10 rounded-xl object-cover" />
            <span>
              <strong className="block text-sm tracking-tight text-[var(--ice)]">Gemini Nexus</strong>
              <small className="block text-[10px] uppercase tracking-[.2em] text-[#C9DFE8]">Track & pay</small>
            </span>
          </a>
          <a href="/" className="flex items-center gap-2 rounded-xl border border-[rgba(120,208,237,0.22)] px-3 py-2 text-xs text-[#C9DFE8] transition hover:border-[var(--c3)]/40 hover:text-[var(--c4)]">
            <ArrowLeft className="size-4" /> Home
          </a>
        </div>
      </header>

      <section className="relative z-10 mx-auto w-full max-w-3xl flex-1 px-5 py-10 sm:py-14 lg:px-8">
        <div className="rounded-[2rem] border border-[rgba(120,208,237,0.18)] bg-[rgba(10,61,78,0.55)] p-5 shadow-2xl shadow-black/10 backdrop-blur-2xl sm:p-7">
          <p className="text-[11px] font-bold uppercase tracking-[.18em] text-[var(--c4)]">Track & pay</p>
          <AnimatedHeading as="h1" className="mt-2 text-4xl font-bold tracking-[-.04em] text-[var(--ice)] sm:text-5xl">Track your order</AnimatedHeading>
          <p className="mt-4 max-w-xl text-base leading-7 text-[#C9DFE8]">
            Enter your ticket number to view progress, delivery, and pay securely when your quote is ready.
          </p>

          <form onSubmit={lookup} className="mt-7 flex flex-col gap-3 sm:flex-row">
            <label className="sr-only" htmlFor="track-ticket">Ticket number</label>
            <input
              id="track-ticket"
              value={ticket}
              onChange={(e) => setTicket(e.target.value.toUpperCase())}
              placeholder="Ticket number (e.g. AC-2610-001)"
              aria-label="Ticket number"
              autoCapitalize="characters"
              className="h-12 w-full rounded-2xl border border-[rgba(120,208,237,0.22)] bg-[var(--c1)]/50 px-4 font-mono text-sm text-[var(--ice)] outline-none placeholder:font-sans placeholder:text-[#C9DFE8] focus:border-[var(--c3)]/60 sm:flex-1"
            />
            <button type="submit" disabled={busy || !ticket.trim()} className="inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-[var(--c3)] px-6 text-sm font-bold text-[var(--ink)] transition hover:bg-[color-mix(in_srgb,var(--c3)_80%,white)] disabled:opacity-50">
              {busy ? <Loader2 className="size-4 animate-spin" /> : <Search className="size-4" />} {busy ? 'Checking…' : 'Track order'}
            </button>
          </form>

          {error && <p role="alert" className="mt-4 flex items-center gap-2 rounded-2xl border border-rose-300/20 bg-rose-300/10 px-4 py-3 text-sm text-rose-200"><AlertCircle className="size-4 shrink-0" /> {error}</p>}
        </div>

        <div ref={resultRef} />

        {result && !result.found && (
          <div className="mt-6 rounded-3xl border border-[rgba(120,208,237,0.22)] bg-[rgba(15,23,42,0.72)] p-6 text-center backdrop-blur-2xl">
            <p className="text-sm text-[#C9DFE8]">We couldn&rsquo;t find <span className="font-mono text-[var(--c4)]">{result.ticketId}</span>. Check the number, or <a href="/chat" className="text-[var(--c4)] underline">ask us in Live Chat</a>.</p>
          </div>
        )}

        {found && (
          <div className="mt-6 space-y-5">
            <div className="rounded-[2rem] border border-[rgba(120,208,237,0.22)] bg-[rgba(15,23,42,0.72)] p-6 shadow-2xl shadow-black/20 backdrop-blur-2xl sm:p-7">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <p className="text-xs font-bold uppercase tracking-[.18em] text-[var(--c4)]">{found.ticketId}</p>
                  <AnimatedHeading as="h2" className="mt-1 break-words text-xl font-semibold text-[var(--ice)]">{found.title}</AnimatedHeading>
                  <p className="mt-1 text-sm text-[#C9DFE8]">{found.serviceType}</p>
                </div>
                <span className={`inline-flex w-fit shrink-0 items-center rounded-full border px-3 py-1.5 text-xs font-bold ${statusTone(found.status)}`}>
                  {found.status}
                </span>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-3">
                <div className="rounded-2xl border border-[rgba(120,208,237,0.14)] bg-[var(--c1)]/35 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-[#C9DFE8]">Submitted</p>
                  <p className="mt-2 text-sm font-medium text-[var(--ice)]">{new Date(found.createdAt).toLocaleDateString('en-GB', { timeZone: 'UTC', day: 'numeric', month: 'short', year: 'numeric' })} (GMT)</p>
                </div>
                <div className="rounded-2xl border border-[rgba(120,208,237,0.14)] bg-[var(--c1)]/35 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-[#C9DFE8]">Total quote</p>
                  <p className="mt-2 text-sm font-medium text-[var(--ice)]">{found.priceGhs != null ? `GHS ${Number(found.priceGhs).toLocaleString()}` : 'Awaiting quote'}</p>
                </div>
                <div className="rounded-2xl border border-[rgba(120,208,237,0.14)] bg-[var(--c1)]/35 p-4">
                  <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-[#C9DFE8]">Payment</p>
                  <p className="mt-2 text-sm font-medium text-[var(--ice)]">
                    {found.priceGhs == null ? 'Not ready' : fullyPaid ? 'Paid in full' : `GHS ${Number(remaining).toLocaleString()} due`}
                  </p>
                </div>
              </div>

              <ScopeBoundary
                items={found.scopeSummary ?? []}
                completionWindow={found.completionWindow ?? completionWindow(found.urgency)}
              />

              <TicketTimeline
                key={found.ticketId}
                status={found.status}
                createdAt={found.createdAt}
                ticketId={found.ticketId}
                revisionCount={found.revisionCount}
                clientSignoffAt={found.clientSignoffAt}
                commissionStatus={found.commissionStatus}
              />
            </div>

            {payReturn && (
              <div role="status" className={`rounded-3xl border px-5 py-4 text-sm ${payReturn.status === 'paid' ? 'border-emerald-300/25 bg-emerald-300/10 text-emerald-100' : payReturn.status === 'pending' ? 'border-amber-300/25 bg-amber-300/10 text-amber-100' : 'border-rose-300/25 bg-rose-300/10 text-rose-100'}`}>
                <div className="flex items-start gap-3">
                  {payReturn.status === 'paid' ? <CheckCircle2 className="mt-0.5 size-4 shrink-0" /> : <Clock3 className="mt-0.5 size-4 shrink-0" />}
                  <p>
                    {payReturn.status === 'paid'
                      ? `Payment confirmed${payReturn.amountGhs ? ` (GHS ${Number(payReturn.amountGhs).toLocaleString()})` : ''}. Thank you. Your ticket will update shortly.`
                      : payReturn.status === 'pending'
                        ? (payReturn.timedOut
                          ? 'We’re still confirming your payment with Paystack. Please check back on your tracking page shortly — do not pay again.'
                          : 'Payment pending — we’re confirming your payment with Paystack. Please don’t pay again.')
                        : `Payment status: ${payReturn.status}. If you were charged, contact us in Live Chat and we’ll sort it out.`}
                  </p>
                </div>
              </div>
            )}

            {/* check-group1: result.paymentStatus === 'pending' */}
            {(found.paymentStatus === 'pending' || found.paymentStatus === 'failed') && !payReturn && (
              <p role="status" className={`rounded-2xl border px-4 py-3 text-sm ${found.paymentStatus === 'pending' ? 'border-amber-300/25 bg-amber-300/10 text-amber-100' : 'border-rose-300/25 bg-rose-300/10 text-rose-100'}`}>
                {found.paymentStatus === 'pending'
                  ? 'Payment pending — we’re confirming your payment with Paystack. Please don’t pay again.'
                  : 'The last payment attempt didn’t complete. You can try again below — you won’t be charged twice for a paid ticket.'}
              </p>
            )}

            {canPay && (
              <section aria-label="Pay for this ticket" className="rounded-[2rem] border border-[rgba(120,208,237,0.22)] bg-[linear-gradient(180deg,rgba(10,61,78,0.88),rgba(12,71,90,0.76))] p-5 shadow-xl shadow-black/10 sm:p-7">
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div>
                    <p className="inline-flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.16em] text-[var(--c4)]">
                      <CreditCard className="size-3.5" /> Secure payment
                    </p>
                    <h3 className="mt-2 text-2xl font-bold tracking-tight text-[var(--ice)]">Pay securely</h3>
                    <p className="mt-2 max-w-xl text-sm leading-7 text-[#D6EAF2]">
                      Complete payment with Paystack (card or Mobile Money). Use the same contact details you used on your brief.
                    </p>
                  </div>
                  <div className="rounded-2xl border border-[rgba(120,208,237,0.18)] bg-[rgba(6,34,43,0.18)] px-4 py-3 sm:min-w-[200px]">
                    <p className="text-[11px] font-semibold uppercase tracking-[.14em] text-[#C9DFE8]">Amount due</p>
                    <p className="mt-1 text-2xl font-bold text-[var(--ice)]">GHS {Number(remaining).toLocaleString()}</p>
                    {(found.paidGhs ?? 0) > 0 && <p className="mt-1 text-xs text-[#C9DFE8]">Paid so far: GHS {Number(found.paidGhs).toLocaleString()} of GHS {Number(found.priceGhs).toLocaleString()}</p>}
                  </div>
                </div>

                <form
                  className="mt-6 space-y-3"
                  onSubmit={async (e) => {
                    e.preventDefault()
                    const contact = payContact.trim()
                    if (!contact) {
                      setPayError('Enter the phone number or email used for this ticket.')
                      return
                    }
                    setPayBusy(true)
                    setPayError('')
                    try {
                      const res = await fetch('/api/payments/paystack/initialize', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', ...idempotencyHeaders(payKeyRef.current) },
                        body: JSON.stringify({ ticketId: found.ticketId, contact }),
                      })
                      const data = await res.json().catch(() => ({}))
                      if (!res.ok) {
                        const msg = data?.error || 'Could not start the payment. Please try again.'
                        if (res.status === 409 && /already paid/i.test(msg)) {
                          await run(found.ticketId)
                        }
                        throw new Error(msg)
                      }
                      if (!data?.authorizationUrl) throw new Error('Payment link was not returned. Please try again.')
                      window.location.href = data.authorizationUrl
                    } catch (caught) {
                      setPayError(caught instanceof Error ? caught.message : 'Could not start the payment.')
                      setPayBusy(false)
                    }
                  }}
                >
                  <div>
                    <label htmlFor="pay-contact" className="mb-1.5 block text-xs font-medium text-[#D6EAF2]">Phone or email used on this brief</label>
                    <input
                      id="pay-contact"
                      value={payContact}
                      onChange={(e) => { setPayContact(e.target.value); setPayError(''); payKeyRef.current = newIdempotencyKey() }}
                      placeholder="e.g. 024xxxxxxx or you@example.com"
                      aria-label="Phone or email from your brief"
                      autoComplete="email"
                      className="h-12 w-full rounded-2xl border border-[rgba(120,208,237,0.22)] bg-[rgba(6,34,43,0.22)] px-4 text-sm text-[var(--ice)] outline-none placeholder:text-[#C9DFE8]/70 focus:border-[var(--c3)]/70"
                    />
                    <p className="mt-1.5 text-[11px] text-[#C9DFE8]">This must match the contact on the ticket for security.</p>
                  </div>

                  {payError && <p role="alert" className="rounded-xl border border-rose-300/20 bg-rose-300/10 px-3 py-2 text-xs text-rose-200">{payError}</p>}

                  <button type="submit" disabled={payBusy || !payContact.trim()} className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[var(--c3)] px-6 text-sm font-bold text-[var(--ink)] transition hover:bg-[color-mix(in_srgb,var(--c3)_80%,white)] disabled:opacity-50 sm:w-auto">
                    {payBusy ? <Loader2 className="size-4 animate-spin" /> : <ExternalLink className="size-4" />}
                    {payBusy ? 'Starting secure payment…' : 'Continue to Paystack'}
                  </button>
                </form>

                <div className="mt-4 flex flex-wrap gap-x-4 gap-y-2 text-[11px] text-[#C9DFE8]">
                  <span className="inline-flex items-center gap-1.5"><ShieldCheck className="size-3.5 text-[var(--c4)]" /> Secured by Paystack</span>
                  <span>Card or Mobile Money</span>
                  <span>No card details stored by Gemini Nexus</span>
                </div>
              </section>
            )}

            {fullyPaid && (
              <div className="rounded-3xl border border-emerald-300/20 bg-emerald-300/10 px-5 py-4 text-sm text-emerald-100">
                <div className="flex items-start gap-3">
                  <CheckCircle2 className="mt-0.5 size-4 shrink-0" />
                  <div>
                    <p className="font-medium">Payment received</p>
                    <p className="mt-1 text-emerald-100/90">This order is fully paid{found.priceGhs != null ? ` (GHS ${Number(found.priceGhs).toLocaleString()})` : ''}.</p>
                  </div>
                </div>
              </div>
            )}

            {found.priceGhs == null && (
              <div className="rounded-3xl border border-[rgba(120,208,237,0.18)] bg-[rgba(15,23,42,0.55)] px-5 py-4 text-sm text-[#D6EAF2]">
                <div className="flex items-start gap-3">
                  <Receipt className="mt-0.5 size-4 shrink-0 text-[var(--c4)]" />
                  <p>Payment will be available here after your quote is confirmed.</p>
                </div>
              </div>
            )}

            <DeliveryManifest
              ticketId={found.ticketId}
              deliverables={found.deliverables ?? []}
              scopeSummary={found.scopeSummary ?? []}
              fileUrls={found.fileUrls ?? null}
              revisionCount={found.revisionCount ?? 0}
              maxRevisions={found.maxRevisions ?? 2}
              handoffNote={found.handoffNote ?? null}
              handoffAt={found.handoffAt ?? null}
              qaSignedOffAt={found.qaSignedOffAt ?? null}
              delivered={found.delivered ?? /delivered|complete|paid/i.test(found.status)}
            />

            {(found.delivered ?? /delivered|complete|paid/i.test(found.status)) && <PostDeliveryRating ticketId={found.ticketId} />}

            <p className="border-t border-[rgba(120,208,237,0.18)] pt-4 text-xs text-[#C9DFE8]">
              Need help or changes? <a href={`/chat?ticket=${encodeURIComponent(found.ticketId)}`} className="text-[var(--c4)] underline">Continue in Live Chat</a>.
            </p>
          </div>
        )}
      </section>

      <SiteFooter className="relative z-10 mt-auto border-t border-[rgba(120,208,237,0.22)] bg-[var(--c1)]/90 py-10 backdrop-blur-xl" maxWidthClass="max-w-6xl" />
    </main>
  )
}
