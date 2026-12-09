'use client'

import { useEffect, useState } from 'react'
import {
  ArrowRight,
  KeyRound,
  LockKeyhole,
  Menu,
  Search,
  X,
  Zap,
  Pencil,
} from 'lucide-react'
import { SiteFooter } from '@/components/site-footer'
import { BrandLogo } from '@/components/branding'
import { AnimatedHeading } from '@/components/visual/animated-heading'
import { QuickQuote } from '@/components/visual/quick-quote'
import { TestimonialStrip } from '@/components/testimonial-strip'
import { ServiceConstellation } from '@/components/service-constellation'
import { Reveal } from '@/components/visual/reveal'
import { Magnetic } from '@/components/visual/magnetic'
import { ConfidentialityBanner } from '@/components/intake/confidentiality-banner'
import { SessionLanding } from '@/components/session-landing'

const reasons = [
  { title: 'Direct specialist routing', copy: 'Your brief goes straight to the person who knows the work — no call centre, no guessing.', icon: Zap },
  { title: 'Confidential by default', copy: 'Client identities stay hidden from delivery teams. Only admins see your contact details.', icon: LockKeyhole },
  { title: 'Original, tailored work', copy: 'Consultation, coaching and guidance built around your brief, never a recycled template.', icon: Pencil },
]

const REF_KEY = 'inquire_ref'
const UPLINE_KEY = 'inquire_upline'
const REF_DAYS = 30

// Remember which agent's link brought the client here (30 days)
function rememberReferral() {
  const ref = new URLSearchParams(window.location.search).get('ref')
  if (!ref || !/^[A-Za-z0-9]{4,20}$/.test(ref)) return
  const code = ref.toUpperCase()
  localStorage.setItem(REF_KEY, JSON.stringify({ code, at: Date.now() }))
  document.cookie = `${REF_KEY}=${encodeURIComponent(code)}; Max-Age=${REF_DAYS * 86_400}; Path=/; SameSite=Lax${window.location.protocol === 'https:' ? '; Secure' : ''}`
}

// Sub-agent invites use /?upline=CODE. Keep the code until the agent signs up;
// onboarding applies it after the profile is saved.
function rememberUpline() {
  const code = new URLSearchParams(window.location.search).get('upline')
  if (!code || !/^[A-Za-z0-9]{4,20}$/.test(code)) return
  const upper = code.toUpperCase()
  localStorage.setItem(UPLINE_KEY, JSON.stringify({ code: upper, at: Date.now() }))
  document.cookie = `${UPLINE_KEY}=${encodeURIComponent(upper)}; Max-Age=${REF_DAYS * 86_400}; Path=/; SameSite=Lax${window.location.protocol === 'https:' ? '; Secure' : ''}`
}

export default function Page() {
  const [mobileNav, setMobileNav] = useState(false)

  useEffect(() => {
    rememberReferral()
    rememberUpline()
  }, [])

  return (
    <main className="portal-page min-h-screen overflow-x-hidden pb-24 text-[#F8FAFC] selection:bg-[#00F0FF] selection:text-[#060B14] lg:pb-0">
      <SessionLanding />
      <header className="sticky top-0 z-50 h-[calc(64px+env(safe-area-inset-top))] border-b border-[#1B2A40] bg-[#060B14]/90 pt-[env(safe-area-inset-top)] backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-[1120px] items-center justify-between gap-4 px-5 lg:px-8">
          <a href="/" className="flex min-h-11 items-center gap-3 text-left">
            <span className="flex size-9 items-center justify-center rounded-full border border-[rgba(0,240,255,0.14)] bg-[#00F0FF]/10 shadow-[0_0_22px_rgba(0,240,255,0.25)]">
              <BrandLogo width={26} height={26} className="size-6 rounded-full object-cover" />
            </span>
            <span>
              <strong className="block text-sm font-bold tracking-tight text-[#F8FAFC]">Gemini Nexus</strong>
              <small className="block text-[9px] font-semibold uppercase tracking-[.22em] text-[#94A3B8]">Digital operations network</small>
            </span>
          </a>
          <nav className="hidden items-center gap-6 text-sm text-[#94A3B8] md:flex">
            <a href="/workflow" className="transition hover:text-[#00F0FF]">How it works</a>
            <a href="/about" className="transition hover:text-[#00F0FF]">About</a>
            <a href="/faq" className="transition hover:text-[#00F0FF]">Frequently asked questions</a>
            <a href="/chat" className="transition hover:text-[#00F0FF]">Agent chat</a>
            <a href="/intake" className="portal-focus rounded-full bg-[#00F0FF] px-4 py-2 text-xs font-bold text-[#060B14] transition hover:bg-[#F8FAFC]">Start a brief</a>
            <a href="/track" className="portal-focus rounded-full border border-[rgba(0,240,255,0.14)] bg-[#00F0FF]/10 px-4 py-2 text-xs font-bold text-[#F8FAFC] transition hover:bg-[#00F0FF]/20">Ticket lookup</a>
            <a href="/auth/signin" aria-label="Staff sign in" title="Staff sign in" className="portal-focus rounded-full border border-white/10 p-2 text-[#94A3B8] transition hover:border-[#00F0FF]/40 hover:text-[#00F0FF]"><KeyRound className="size-4" /></a>
          </nav>
          <button
            aria-label={mobileNav ? 'Close navigation' : 'Open navigation'}
            aria-expanded={mobileNav}
            onClick={() => setMobileNav(!mobileNav)}
            className="portal-focus inline-flex min-h-11 min-w-11 items-center justify-center rounded-xl border border-[rgba(0,240,255,0.14)] p-2 text-[#F8FAFC] md:hidden"
          >
            {mobileNav ? <X className="size-4" /> : <Menu className="size-4" />}
          </button>
        </div>
        {mobileNav && (
          <nav className="flex flex-col gap-2 border-t border-[#1B2A40] px-5 py-4 text-sm text-[#F8FAFC] md:hidden">
            <a href="/intake" className="flex min-h-11 items-center rounded-lg px-2 hover:bg-white/5">Start a brief</a>
            <a href="/track" className="flex min-h-11 items-center rounded-lg px-2 hover:bg-white/5">Ticket lookup</a>
            <a href="/chat" className="flex min-h-11 items-center rounded-lg px-2 hover:bg-white/5">Agent chat</a>
            <a href="/workflow" className="flex min-h-11 items-center rounded-lg px-2 hover:bg-white/5">How it works</a>
            <a href="/about" className="flex min-h-11 items-center rounded-lg px-2 hover:bg-white/5">About</a>
            <a href="/faq" className="flex min-h-11 items-center rounded-lg px-2 hover:bg-white/5">Frequently asked questions</a>
            <a href="/auth/signin" className="flex min-h-11 items-center rounded-lg px-2 hover:bg-white/5">Staff sign in</a>
          </nav>
        )}
      </header>

      <section className="relative mx-auto max-w-[1120px] overflow-visible px-5 py-14 lg:px-8 lg:py-20">
        <video className="pointer-events-none absolute inset-0 -z-10 h-full w-full object-cover opacity-20 mix-blend-lighten" src="/assets/material-hills.mp4" autoPlay muted loop playsInline preload="none" aria-hidden="true" />
        <div className="portal-aurora -left-10 top-8 h-56 w-56" />
        <div className="portal-aurora right-[8%] top-24 h-72 w-72 [animation-delay:1.8s]" />
        <div className="portal-grid" aria-hidden="true" />
        <div className="relative grid gap-8 lg:grid-cols-[1.1fr_.9fr] lg:items-end lg:gap-12">
          <div className="hero-glow">
            <h1 className="hero-title text-[clamp(2.2rem,8.8vw,4.8rem)] font-bold tracking-[-.055em]">
              <AnimatedHeading as="span" variant="words" className="hero-sentence" style={{ flexWrap: 'nowrap', columnGap: '0.25em', justifyContent: 'flex-start' }}>Serious work.</AnimatedHeading>{' '}
              <AnimatedHeading as="span" variant="words" className="hero-sentence" style={{ flexWrap: 'nowrap', columnGap: '0.25em', justifyContent: 'flex-start' }}>Right specialist.</AnimatedHeading>
            </h1>
            <div className="mt-5 max-w-[60ch] space-y-4 text-base leading-[1.65] text-[#94A3B8] sm:text-lg">
              <p>One secure intake line for research coaching, visual media, and technical consulting. Custom GHS quotes are confirmed before any payment.</p>
              <p>Work with a specialist to solve problems, strengthen your skills, and improve your own deliverables.</p>
            </div>
            <div className="mt-8 flex flex-wrap gap-3">
              <Magnetic><a href="/intake" data-cursor-label="START" className="portal-focus portal-sheen cta-pulse inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#00F0FF] px-6 py-3.5 text-sm font-bold text-[#060B14] shadow-[0_0_32px_rgba(0,240,255,0.3)] transition duration-300 hover:-translate-y-0.5 hover:bg-[#F8FAFC]">Start a brief <ArrowRight className="size-4" /></a></Magnetic>
              <Magnetic><a href="/track" className="portal-focus portal-sheen inline-flex min-h-11 items-center gap-2 rounded-xl border border-[rgba(0,240,255,0.18)] bg-white/[.04] px-6 py-3.5 text-sm font-bold text-[#F8FAFC] backdrop-blur-sm transition duration-300 hover:-translate-y-0.5 hover:border-[#00F0FF]/45 hover:bg-[#00F0FF]/[.07]"><Search className="size-4" /> Track a ticket</a></Magnetic>
            </div>
            <div className="mt-8 flex flex-wrap gap-2 text-[11px] font-semibold text-[#94A3B8]">
              {['No deposit before quote', 'Confidential intake', 'Live human support'].map((item) => (
                <span key={item} className="inline-flex items-center gap-2 rounded-full border border-[rgba(0,240,255,0.12)] bg-[#060B14]/45 px-4 py-2 backdrop-blur-sm">
                  <span className="size-1 rounded-full bg-[#00F0FF]" />{item}
                </span>
              ))}
            </div>
          </div>

          <Reveal delay={120} className="relative">
            <div className="portal-glass portal-sheen float-soft relative overflow-hidden rounded-[2rem] p-5 lg:p-6">
              <div className="absolute right-0 top-0 h-40 w-40 rounded-full bg-[#00F0FF]/10 blur-3xl" aria-hidden="true" />
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[.22em] text-[#00F0FF]">Operations console</p>
                  <p className="mt-2 text-sm leading-[1.65] text-[#94A3B8]">From rough idea to specialist action.</p>
                </div>
                <span className="rounded-full border border-emerald-300/25 bg-emerald-300/10 px-3 py-1 text-[10px] font-bold uppercase tracking-[.14em] text-emerald-200">Live</span>
              </div>
              <div className="mt-6 space-y-4">
                {[
                  { label: 'Brief received', value: 'Secure intake', tone: 'text-[#00F0FF]' },
                  { label: 'Specialist routing', value: 'Matched by track', tone: 'text-[#F8FAFC]' },
                  { label: 'Quote confirmation', value: 'Before any payment', tone: 'text-emerald-200' },
                ].map((row, index) => (
                  <div key={row.label} className="metric-card flex items-center justify-between gap-4 rounded-2xl border border-[rgba(0,240,255,0.12)] bg-[#060B14]/55 p-5 lg:p-6">
                    <div className="flex items-center gap-3">
                      <span className="flex size-8 items-center justify-center rounded-xl bg-[#00F0FF]/10 text-xs font-bold text-[#00F0FF]">0{index + 1}</span>
                      <span className="text-sm text-[#94A3B8]">{row.label}</span>
                    </div>
                    <span className={`text-sm font-semibold ${row.tone}`}>{row.value}</span>
                  </div>
                ))}
              </div>
              <div className="mt-6 grid grid-cols-3 gap-3 border-t border-[rgba(0,240,255,0.12)] pt-4">
                {[['3', 'focused steps'], ['3', 'specialist lanes'], ['0', 'deposit to start']].map(([value, label]) => (
                  <div key={label} className="text-center">
                    <p className="text-xl font-bold tracking-tight text-[#F8FAFC]">{value}</p>
                    <p className="mt-2 text-[10px] uppercase tracking-[.12em] text-[#94A3B8]">{label}</p>
                  </div>
                ))}
              </div>
            </div>
          </Reveal>
        </div>
      </section>

      <section className="mx-auto max-w-[1120px] px-5 py-14 lg:px-8 lg:py-20">
        <ConfidentialityBanner />
      </section>

      <section aria-labelledby="why-nexus" className="mx-auto max-w-[1120px] px-5 py-14 lg:px-8 lg:py-20">
        <Reveal>
          <AnimatedHeading as="h2" id="why-nexus" className="text-2xl font-bold tracking-tight text-[#F8FAFC] sm:text-3xl">Why teams use Nexus</AnimatedHeading>
          <p className="mt-3 max-w-[60ch] text-base leading-[1.65] text-[#94A3B8]">A faster route from a rough idea to the right expert — with the safeguards academic and technical work needs.</p>
          <div className="mt-8 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {reasons.map(({ title, copy, icon: Icon }, index) => (
              <Reveal key={title} delay={index * 70}>
                <article className="portal-glass portal-sheen group h-full rounded-2xl p-5 transition-all duration-300 hover:-translate-y-1 hover:border-[#00F0FF]/35 lg:p-6">
                  <span className="flex size-10 items-center justify-center rounded-xl border border-[rgba(0,240,255,0.14)] bg-[#00F0FF]/10 text-[#00F0FF] transition duration-300 group-hover:scale-105 group-hover:bg-[#00F0FF]/15 group-hover:shadow-[0_0_24px_rgba(0,240,255,0.18)]"><Icon className="size-5" /></span>
                  <h3 className="mt-4 text-base font-bold text-[#F8FAFC]">{title}</h3>
                  <p className="mt-2 max-w-[60ch] text-base leading-[1.65] text-[#94A3B8]">{copy}</p>
                </article>
              </Reveal>
            ))}
          </div>
        </Reveal>
      </section>

      <ServiceConstellation />
      <QuickQuote />
      <TestimonialStrip />

      <section className="mx-auto max-w-[1120px] px-5 py-14 lg:px-8 lg:py-20">
        <Reveal>
          <div className="portal-glass portal-sheen relative flex flex-col items-start justify-between gap-6 overflow-hidden rounded-3xl p-5 sm:flex-row sm:items-center lg:p-6">
            <div className="pointer-events-none absolute -right-10 -top-10 h-40 w-40 rounded-full bg-[#00F0FF]/10 blur-3xl" aria-hidden="true" />
            <div className="max-w-[60ch]">
              <p className="text-xs font-bold uppercase tracking-[.18em] text-[#00F0FF]">Three focused steps</p>
              <AnimatedHeading as="h2" className="mt-3 text-xl font-bold text-[#F8FAFC]">Scope, brief, dispatch — each on its own page.</AnimatedHeading>
              <p className="mt-3 text-base leading-[1.65] text-[#94A3B8]">Your progress is saved as you go. Nothing goes to payment before a specialist confirms the quote.</p>
            </div>
            <Magnetic><a href="/intake" data-cursor-label="START" className="portal-focus cta-pulse inline-flex min-h-11 items-center gap-2 rounded-xl bg-[#00F0FF] px-6 py-3 text-sm font-bold text-[#060B14] transition duration-300 hover:-translate-y-0.5 hover:bg-[#F8FAFC]">Open intake <ArrowRight className="size-4" /></a></Magnetic>
          </div>
        </Reveal>
      </section>

      <SiteFooter />
    </main>
  )
}
