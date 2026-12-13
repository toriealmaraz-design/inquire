'use client'

import { useState } from 'react'
import { ArrowRight, BookOpen, Code2, FileText, ChevronDown, ClipboardList, BadgeCheck, CreditCard } from 'lucide-react'
import { QuoteEstimator, type QuoteSelection } from '@/components/quote-estimator'
import { SiteFooter } from '@/components/site-footer'
import { BrandLogo } from '@/components/branding'
import { ShaderGradient } from '@/components/shader-gradient'

const services = [
  { name: 'Research help', price: 'GHS 8 / page', turnaround: '3–5 days', track: 'academic', icon: BookOpen },
  { name: 'Slides & visuals', price: 'GHS 12 / slide', turnaround: '3–5 days', track: 'media', icon: FileText },
  { name: 'Code & data', price: 'GHS 30 / hour', turnaround: '3–5 days', track: 'systems', icon: Code2 },
]

const steps = [
  { label: 'Tell us what you need', icon: ClipboardList },
  { label: 'Get a quote', icon: BadgeCheck },
  { label: 'Pay & start', icon: CreditCard },
]

export default function HomePage() {
  const [urgency, setUrgency] = useState('Standard')
  const [selection, setSelection] = useState<QuoteSelection>({
    category: 'Proofreading & Formatting', track: 'academic', academicLevel: 'Undergraduate', volume: 6,
    unit: 'pages', urgency: 'Standard', citationAudit: false, low: 48, high: 84,
  })

  return (
    <main className="relative isolate min-h-screen overflow-x-hidden bg-[#06121d] text-slate-100">
      <ShaderGradient />
      <div className="pointer-events-none absolute inset-0 z-0 bg-gradient-to-b from-[#06121d]/5 via-[#06121d]/15 to-[#06121d]/60" aria-hidden="true" />
      <div className="relative z-10">
      <header className="mx-auto flex max-w-6xl items-center px-5 py-4 sm:px-6">
        <a href="/" aria-label="Gemini Nexus home" className="flex min-h-12 items-center gap-3">
          <BrandLogo width={40} height={40} className="size-10 rounded-xl object-cover" />
          <span className="font-semibold text-white">Gemini Nexus</span>
        </a>
      </header>

      <section className="mx-auto max-w-6xl px-5 pb-12 pt-10 sm:px-6 sm:pt-16">
        <div className="max-w-3xl">
          <h1 className="text-balance text-4xl font-bold leading-tight tracking-tight text-white sm:text-6xl">Get expert help, fast.</h1>
          <p className="mt-4 text-base leading-relaxed text-slate-300">Tell us what you need. We&apos;ll send a price before work starts.</p>
          <div className="mt-7 flex flex-col gap-3 sm:flex-row">
            <a href={`/intake?track=${selection.track}`} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-cyan-300 px-5 text-base font-bold text-slate-950 hover:bg-cyan-200">Start a brief <ArrowRight className="size-4" /></a>
            <a href="/track" className="flex min-h-12 items-center justify-center rounded-xl border border-white/20 px-5 text-base font-semibold text-white hover:bg-white/5">Track a ticket</a>
          </div>
          <p className="mt-3 text-base text-slate-300">No deposit to get a quote.</p>
        </div>
      </section>

      <section aria-labelledby="services-title" className="mx-auto max-w-6xl px-5 py-8 sm:px-6">
        <h2 id="services-title" className="text-2xl font-bold text-white">Services</h2>
        <div className="mt-4 flex flex-col gap-3">
          {services.map(({ name, price, turnaround, track, icon: Icon }) => (
            <details key={name} className="group rounded-2xl border border-white/15 bg-white/[.04]">
              <summary className="flex min-h-20 cursor-pointer list-none items-center gap-4 p-4 [&::-webkit-details-marker]:hidden">
                <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-cyan-300/10 text-cyan-200"><Icon className="size-5" aria-hidden="true" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block text-base font-semibold text-white">{name}</span>
                  <span className="mt-1 flex flex-wrap gap-x-4 text-base text-slate-300"><span>From {price}</span><span>{turnaround}</span></span>
                </span>
                <ChevronDown className="size-5 shrink-0 text-slate-400 transition group-open:rotate-180" aria-hidden="true" />
              </summary>
              <div className="border-t border-white/10 px-4 py-3">
                <a href={`/intake?track=${track}`} className="inline-flex min-h-12 items-center gap-2 rounded-lg px-2 text-base font-semibold text-cyan-200 hover:bg-white/5">Start a brief <ArrowRight className="size-4" /></a>
              </div>
            </details>
          ))}
        </div>
      </section>

      <section aria-labelledby="estimate-title" className="mx-auto max-w-6xl px-5 py-8 sm:px-6">
        <div className="max-w-2xl">
          <h2 id="estimate-title" className="text-2xl font-bold text-white">Get an estimate</h2>
          <p className="mt-2 text-base leading-relaxed text-slate-300">Choose a service and size to see a price range.</p>
        </div>
        <div className="mt-4 max-w-2xl">
          <QuoteEstimator urgency={urgency} setUrgency={setUrgency} onChange={setSelection} />
        </div>
      </section>

      <section aria-label="How it works" className="mx-auto max-w-6xl px-5 py-8 sm:px-6">
        <ol className="flex flex-col gap-3 sm:flex-row">
          {steps.map(({ label, icon: Icon }) => (
            <li key={label} className="flex min-h-16 flex-1 items-center gap-3 rounded-xl border border-white/10 bg-white/[.03] px-4 py-3">
              <Icon className="size-5 shrink-0 text-cyan-200" aria-hidden="true" />
              <span className="text-base font-semibold text-white">{label}</span>
            </li>
          ))}
        </ol>
        <p className="mt-4 text-base text-slate-300">Your details stay private.</p>
      </section>

      <SiteFooter />
      </div>
    </main>
  )
}
