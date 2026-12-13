'use client'

import { useCallback, useEffect, useState } from 'react'
import { ArrowLeft, ArrowRight, Check, Paperclip, Send, X } from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { BrandLogo } from '@/components/branding'
import { QuoteEstimator, type QuoteSelection } from '@/components/quote-estimator'
import { SiteFooter } from '@/components/site-footer'

type Track = 'academic' | 'media' | 'systems'
const services = [
  { id: 'academic' as Track, name: 'Research help' },
  { id: 'media' as Track, name: 'Slides & visuals' },
  { id: 'systems' as Track, name: 'Code & data' },
]
const MAX_FILE_BYTES = 15 * 1024 * 1024
const REF_KEY = 'inquire_ref'
const REF_DAYS = 30
const panel = 'rounded-2xl border border-white/15 bg-white/[.04] p-5 sm:p-7'
const field = 'mt-2 min-h-12 w-full rounded-xl border border-white/15 bg-black/20 px-4 text-base text-white outline-none placeholder:text-slate-500 focus:border-cyan-300/60'

function readReferral(): string {
  try {
    const cookie = document.cookie.split('; ').find((item) => item.startsWith(`${REF_KEY}=`))?.split('=').slice(1).join('=')
    if (cookie) return decodeURIComponent(cookie)
    const saved = JSON.parse(localStorage.getItem(REF_KEY) || 'null')
    if (saved?.code && Date.now() - saved.at < REF_DAYS * 86_400_000) return saved.code
  } catch {}
  return ''
}

export function IntakeForm({ initialTrack }: { initialTrack: Track }) {
  const [step, setStep] = useState(0)
  const [track, setTrack] = useState<Track>(initialTrack)
  const [quote, setQuote] = useState<QuoteSelection>({ category: 'Proofreading & Formatting', track: 'academic', academicLevel: 'Undergraduate', volume: 6, unit: 'pages', urgency: 'Standard', citationAudit: false, low: 48, high: 84 })
  const [urgency, setUrgency] = useState('Standard')
  const [title, setTitle] = useState('')
  const [brief, setBrief] = useState('')
  const [contact, setContact] = useState('')
  const [file, setFile] = useState<File | null>(null)
  const [ticketId, setTicketId] = useState('')
  const [sent, setSent] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => {
    const ref = new URLSearchParams(window.location.search).get('ref')
    if (ref && /^[A-Za-z0-9]{4,20}$/.test(ref)) {
      const normalized = ref.toUpperCase()
      localStorage.setItem(REF_KEY, JSON.stringify({ code: normalized, at: Date.now() }))
      document.cookie = `${REF_KEY}=${encodeURIComponent(normalized)}; Max-Age=${REF_DAYS * 86_400}; Path=/; SameSite=Lax${window.location.protocol === 'https:' ? '; Secure' : ''}`
    }
  }, [])

  const updateQuote = useCallback((selection: QuoteSelection) => {
    setQuote(selection)
    setTrack(selection.track)
    setUrgency(selection.urgency)
  }, [])

  const selectFile = (next: File | null) => {
    setError('')
    if (next && next.size > MAX_FILE_BYTES) {
      setError('File must be under 15 MB.')
      setFile(null)
      return
    }
    setFile(next)
  }

  const dispatch = async () => {
    if (submitting) return
    if (!title.trim() || !brief.trim() || !contact.trim()) {
      setError('Add a title, brief, and contact detail.')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      let fileUrls = ''
      if (file) {
        const supabase = createClient()
        const path = `intake/${Date.now()}-${file.name.replace(/[^a-zA-Z0-9._-]/g, '_')}`
        const { error: uploadError } = await supabase.storage.from('uploads').upload(path, file, { upsert: false })
        if (uploadError) throw new Error('Upload failed. Try again or remove the file.')
        fileUrls = supabase.storage.from('uploads').getPublicUrl(path).data.publicUrl
      }
      const response = await fetch('/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ category: track, serviceType: quote.category, title, scope: `${quote.volume} ${quote.unit}`, urgency: quote.urgency, clientContact: contact, briefDetails: `${brief}\n\nEstimate: GHS ${quote.low}–${quote.high}; ${quote.academicLevel}; ${quote.citationAudit ? 'citation audit included' : 'no citation audit'}. Final quote confirmed after review.`, fileUrls, ref: readReferral() }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Could not send your brief. Try again.')
      setTicketId(data.ticketId || '')
      setSent(true)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong. Try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const reset = () => {
    setSent(false)
    setStep(0)
    setBrief('')
    setTitle('')
    setContact('')
    setFile(null)
    setTicketId('')
    setError('')
  }

  if (sent) return (
    <main className="flex min-h-screen flex-col bg-[#06121d] text-slate-100">
      <SiteHeader />
      <section className="mx-auto flex w-full max-w-xl flex-1 items-center px-5 py-12">
        <div className={`${panel} w-full text-center`}>
          <Check className="mx-auto size-10 text-cyan-200" aria-hidden="true" />
          <h1 className="mt-4 text-3xl font-bold text-white">Brief sent</h1>
          <p className="mt-2 text-base text-slate-300">We&apos;ll review it and send you a price.</p>
          {ticketId && <p className="mt-4 font-mono text-base text-cyan-200">{ticketId}</p>}
          <div className="mt-6 flex flex-col gap-3">
            {ticketId && <a href={`/track?id=${encodeURIComponent(ticketId)}`} className="flex min-h-12 items-center justify-center rounded-xl bg-cyan-300 px-4 text-base font-bold text-slate-950">Track a ticket</a>}
            <button type="button" onClick={reset} className="min-h-12 rounded-xl border border-white/20 px-4 text-base font-semibold text-white">Start another brief</button>
          </div>
        </div>
      </section>
      <SiteFooter />
    </main>
  )

  const steps = ['Service & price', 'Your brief', 'Contact']
  return (
    <main className="min-h-screen bg-[#06121d] text-slate-100">
      <SiteHeader />
      <section className="mx-auto max-w-3xl px-5 py-8 sm:py-12">
        <a href="/" className="inline-flex min-h-12 items-center gap-2 text-base text-slate-300 hover:text-white"><ArrowLeft className="size-4" /> Home</a>
        <h1 className="mt-5 text-3xl font-bold text-white sm:text-4xl">Start a brief</h1>
        <p className="mt-2 text-base leading-relaxed text-slate-300">Choose a service, tell us what you need, then add your contact.</p>

        <div className={`${panel} mt-6`}>
          <div className="flex items-center justify-between gap-4">
            <h2 className="text-xl font-bold text-white">{steps[step]}</h2>
            <span className="text-base text-slate-300">{step + 1} of 3</span>
          </div>
          <div className="mt-4 flex gap-2" aria-label="Brief steps">
            {steps.map((label, index) => <span key={label} aria-label={`Step ${index + 1}: ${label}`} className={`h-1.5 flex-1 rounded-full ${index <= step ? 'bg-cyan-300' : 'bg-white/15'}`} />)}
          </div>

          {step === 0 && <>
            <fieldset className="mt-6">
              <legend className="text-base font-semibold text-white">Choose a service</legend>
              <div className="mt-3 flex flex-col gap-2">
                {services.map((service) => <button key={service.id} type="button" onClick={() => setTrack(service.id)} aria-pressed={track === service.id} className={`flex min-h-12 items-center justify-between rounded-xl border px-4 text-left text-base ${track === service.id ? 'border-cyan-300 bg-cyan-300/10 text-white' : 'border-white/15 text-slate-300'}`}>
                  {service.name}{track === service.id && <Check className="size-4 text-cyan-200" aria-hidden="true" />}
                </button>)}
              </div>
            </fieldset>
            <QuoteEstimator key={track} initialTrack={track} urgency={urgency} setUrgency={setUrgency} onChange={updateQuote} />
          </>}

          {step === 1 && <div className="mt-6 flex flex-col gap-5">
            <label className="text-base font-semibold text-white" htmlFor="brief-title">Brief title<input id="brief-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} placeholder="What do you need help with?" className={field} /></label>
            <label className="text-base font-semibold text-white" htmlFor="brief-details">What do you need?<textarea id="brief-details" value={brief} onChange={(event) => setBrief(event.target.value)} maxLength={1600} placeholder="Add the key details." className={`${field} min-h-36 resize-y py-3`} /></label>
            <label htmlFor="attachment" className="flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border border-dashed border-white/20 px-4 py-3 text-base text-slate-300"><Paperclip className="size-5 text-cyan-200" />{file ? file.name : 'Attach a file (optional)'}<input id="attachment" type="file" accept=".pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.zip,.png,.jpg,.jpeg,.webp,.txt" className="sr-only" onChange={(event) => selectFile(event.target.files?.[0] ?? null)} /></label>
            {file && <button type="button" onClick={() => selectFile(null)} className="flex min-h-12 items-center gap-2 text-base text-slate-300"><X className="size-4" /> Remove file</button>}
          </div>}

          {step === 2 && <label className="mt-6 block text-base font-semibold text-white" htmlFor="contact">Email or phone<input id="contact" value={contact} onChange={(event) => setContact(event.target.value)} placeholder="you@example.com or 024 000 0000" className={field} /></label>}

          {error && <p role="alert" className="mt-5 text-base text-rose-200">{error}</p>}
          {step < 2 ? <button type="button" onClick={() => {
            if (step === 1 && (!title.trim() || !brief.trim())) { setError('Add a title and brief to continue.'); return }
            setError('')
            setStep(step + 1)
          }} className="mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-cyan-300 px-4 text-base font-bold text-slate-950 hover:bg-cyan-200">Continue <ArrowRight className="size-4" /></button> : <button type="button" disabled={submitting} onClick={dispatch} className="mt-6 flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-cyan-300 px-4 text-base font-bold text-slate-950 hover:bg-cyan-200 disabled:opacity-50"><Send className="size-4" />{submitting ? 'Sending…' : 'Send brief'}</button>}
        </div>
      </section>
      <SiteFooter />
    </main>
  )
}

function SiteHeader() {
  return <header className="border-b border-white/10">
    <div className="mx-auto flex max-w-6xl items-center justify-between px-5 py-3 sm:px-6">
      <a href="/" className="flex min-h-12 items-center gap-3"><BrandLogo width={40} height={40} className="size-10 rounded-xl object-cover" /><span className="hidden font-semibold text-white sm:inline">Gemini Nexus</span></a>
      <a href="/track" className="flex min-h-12 items-center px-3 text-base font-semibold text-slate-300 hover:text-white">Track a ticket</a>
    </div>
  </header>
}
