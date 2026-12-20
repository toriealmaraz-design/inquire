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

export default function Page() {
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
          </nav>
        </div>
      </header>

      <section className="relative mx-auto max-w-[1120px] overflow-visible px-5 py-14 lg:px-8 lg:py-20">
        <video className="pointer-events-none absolute inset-0 -z-10 h-full w-full object-cover opacity-20 mix-blend-lighten" src="/assets/material-hills.mp4" autoPlay muted loop playsInline preload="none" aria-hidden="true" />
        <div className="portal-aurora -left-10 top-8 h-56 w-56" />
        <div className="portal-aurora right-[8%] top-24 h-72 w-72 [animation-delay:1.8s]" />
        <div className="portal-grid" aria-hidden="true" />
        <div className="relative grid gap-8 lg:grid-cols-[1.1fr_.9fr] lg:items-end lg:gap-12">
          <div className="hero-glow">
            <h1 className="hero-title text-[clamp(2.2rem,8.8vw,4.8rem)] font-bold tracking-[-.055em]">
              <AnimatedHeading as="span" variant="words" className="hero-sentence" style={{ flexWrap: 'nowrap', columnGap: '0.25em', justifyContent: 'flex-start' }}>Serious work.</AnimatedHeading>
            </h1>
            <p className="mt-8 max-w-[60ch] text-base leading-[1.65] text-[#94A3B8]">
              One secure intake line for research coaching, visual media, and technical consulting. Custom GHS quotes are confirmed before any payment.
            </p>
          </div>

          <Reveal delay={120} className="relative">
            <div className="portal-glass portal-sheen float-soft relative overflow-hidden rounded-[2rem] p-5 lg:p-6">
              <div className="absolute right-0 top-0 h-40 w-40 rounded-full bg-[#00F0FF]/10 blur-3xl" aria-hidden="true" />
              <div className="flex items-center justify-between gap-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-[.22em] text-[#00F0FF]">Operations</p>
                  <p className="mt-2 text-sm leading-[1.65] text-[#94A3B8]">From rough idea to specialist action.</p>
                </div>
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
          <p className="mt-3 text-base leading-[1.65] text-[#94A3B8]">A faster route from a rough idea to the right expert.</p>
        </Reveal>
      </section>

      <SiteFooter />
    </main>
  )
}
