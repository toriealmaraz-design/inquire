'use client'

import { useState } from 'react'
import { Menu, X } from 'lucide-react'
import { BrandLogo } from '@/components/branding'
import { QuickQuote } from '@/components/visual/quick-quote'
import { SiteFooter } from '@/components/site-footer'

const lanes = [
  {
    name: 'Research and learning',
    covers: 'Literature reviews, proposals, data analysis, study guidance',
    price: 'GHS 8/page',
    turnaround: '24–72 hours',
    href: '/intake?track=academic',
  },
  {
    name: 'Presentations and visuals',
    covers: 'Slide decks, infographics, layout and formatting',
    price: 'GHS 12/slide',
    turnaround: '24–48 hours',
    href: '/intake?track=media',
  },
  {
    name: 'Software and technical consulting',
    covers: 'Debugging, code reviews, databases, system setup guidance',
    price: 'GHS 30/hour',
    turnaround: 'Same day to 72 hours',
    href: '/intake?track=systems',
  },
]

const steps = [
  {
    number: '1',
    title: 'Submit a brief',
    detail: 'Tell us the subject, deadline and what you need help with. It takes about three minutes.',
  },
  {
    number: '2',
    title: 'Get a quote',
    detail: 'A specialist reviews your brief and confirms a GHS quote before any payment.',
  },
  {
    number: '3',
    title: 'Track delivery',
    detail: 'Follow progress with your ticket ID until the work is ready for review.',
  },
]

export default function HomePage() {
  const [menuOpen, setMenuOpen] = useState(false)

  return (
    <div className="min-h-screen bg-[#060B14] text-[#E6EDF7]" style={{ fontFamily: 'var(--font-ibm-plex-sans), "IBM Plex Sans", ui-sans-serif, system-ui, sans-serif' }}>
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-50 focus:rounded-[6px] focus:bg-[#22D3EE] focus:px-4 focus:py-3 focus:text-[14px] focus:font-semibold focus:text-[#060B14] focus:outline-none"
      >
        Skip to content
      </a>

      <header className="border-b border-[#1B2A40] bg-[#060B14]">
        <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-4 px-5 py-4 lg:px-8">
          <a href="/" className="flex items-center gap-3 rounded-[6px] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]" aria-label="Gemini Nexus home">
            <span className="flex size-9 items-center justify-center rounded-[6px] border border-[#1B2A40] bg-[#0E1726]">
              <BrandLogo width={24} height={24} className="size-6 rounded-[4px] object-cover" />
            </span>
            <span>
              <span className="block text-[14px] font-semibold tracking-[-0.01em] text-[#E6EDF7]" style={{ fontFamily: 'var(--font-space-grotesk), "Space Grotesk", ui-sans-serif, sans-serif' }}>Gemini Nexus</span>
              <span className="block text-[12px] text-[#93A4BC]">Academic and technical support</span>
            </span>
          </a>

          <nav aria-label="Primary" className="hidden items-center gap-5 text-[14px] text-[#93A4BC] md:flex">
            <a href="/intake" className="rounded-[4px] transition-colors hover:text-[#E6EDF7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]">Start a brief</a>
            <a href="/track" className="rounded-[4px] transition-colors hover:text-[#E6EDF7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]">Track a ticket</a>
            <a href="/chat" className="rounded-[4px] transition-colors hover:text-[#E6EDF7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]">Chat</a>
            <a href="/faq" className="rounded-[4px] transition-colors hover:text-[#E6EDF7] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]">Questions</a>
            <a href="/auth/signin" className="inline-flex min-h-[44px] items-center rounded-[6px] border border-[#1B2A40] px-4 text-[14px] font-semibold text-[#E6EDF7] transition-colors hover:border-[#22D3EE] hover:text-[#22D3EE] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]">Staff sign in</a>
          </nav>

          <button
            type="button"
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            aria-expanded={menuOpen}
            aria-controls="mobile-nav"
            onClick={() => setMenuOpen((v) => !v)}
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-[6px] border border-[#1B2A40] text-[#E6EDF7] transition-colors hover:border-[#22D3EE] md:hidden focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
          >
            {menuOpen ? <X className="size-5" /> : <Menu className="size-5" />}
          </button>
        </div>

        {menuOpen && (
          <nav id="mobile-nav" aria-label="Mobile" className="border-t border-[#1B2A40] px-5 py-3 md:hidden">
            <div className="flex flex-col">
              {[
                { href: '/intake', label: 'Start a brief' },
                { href: '/track', label: 'Track a ticket' },
                { href: '/chat', label: 'Chat' },
                { href: '/faq', label: 'Questions' },
                { href: '/auth/signin', label: 'Staff sign in' },
              ].map((item) => (
                <a key={item.href} href={item.href} className="flex min-h-[44px] items-center rounded-[6px] px-2 text-[14px] text-[#E6EDF7] hover:bg-[#0E1726] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]">
                  {item.label}
                </a>
              ))}
            </div>
          </nav>
        )}
        <div className="h-px w-full bg-[#22D3EE]/35" aria-hidden="true" />
      </header>

      <main id="main">
        <section className="mx-auto max-w-[1200px] px-5 pb-12 pt-10 lg:px-8 lg:pb-16 lg:pt-16">
          <div className="grid gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,480px)] lg:items-start lg:gap-12">
            <div className="max-w-[60ch]">
              <p className="text-[14px] font-semibold text-[#22D3EE]" style={{ fontFamily: 'var(--font-space-grotesk), "Space Grotesk", ui-sans-serif, sans-serif' }}>Gemini Nexus, Ghana</p>
              <h1
                className="mt-4 text-[40px] font-semibold tracking-[-0.03em] text-[#E6EDF7] sm:text-[56px]"
                style={{ lineHeight: 1.05, fontFamily: 'var(--font-space-grotesk), "Space Grotesk", ui-sans-serif, sans-serif' }}
              >
                Serious work. Right specialist.
              </h1>
              <p className="mt-6 text-[16px] leading-[1.6] text-[#93A4BC]">
                Get a specialist, a clear GHS quote, and a tracked ticket for research, presentations, or technical work. Custom GHS quotes are confirmed before any payment.
              </p>
              <p className="mt-4 text-[14px] leading-[1.6] text-[#93A4BC]">
                We provide structuring, debugging, formatting and study guidance — not finished work to submit as your own.
              </p>

              <div className="mt-8 flex flex-wrap gap-3">
                <a
                  href="/intake"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] bg-[#22D3EE] px-5 py-3 text-[14px] font-semibold text-[#060B14] transition-colors hover:bg-[#67E8F9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
                >
                  Start a brief
                </a>
                <a
                  href="/track"
                  className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-[#1B2A40] bg-transparent px-5 py-3 text-[14px] font-semibold text-[#E6EDF7] transition-colors hover:border-[#22D3EE] hover:text-[#22D3EE] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
                >
                  Track a ticket
                </a>
              </div>

              <div className="mt-8 space-y-3 border-t border-[#1B2A40] pt-6 text-[14px] leading-[1.6] text-[#93A4BC]">
                <p>
                  <span className="font-semibold text-[#E6EDF7]">Sample quote:</span> 4,000-word literature review, 5 days: <span className="font-mono text-[#E6EDF7]" style={{ fontFamily: 'var(--font-ibm-plex-mono), "IBM Plex Mono", ui-monospace, monospace' }}>GHS 160</span>.
                </p>
                <p>
                  Questions before you start? <a href="https://wa.me/233206478727" className="rounded-[2px] text-[#22D3EE] underline decoration-[#22D3EE]/40 underline-offset-4 transition-colors hover:decoration-[#22D3EE] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]">Message us on WhatsApp</a>.
                </p>
              </div>
            </div>

            <div className="min-w-0">
              <QuickQuote />
            </div>
          </div>
        </section>

        <section aria-labelledby="lanes-heading" className="border-t border-[#1B2A40]">
          <div className="mx-auto max-w-[1200px] px-5 py-12 lg:px-8 lg:py-16">
            <div className="max-w-[60ch]">
              <h2 id="lanes-heading" className="text-[32px] font-semibold tracking-[-0.02em] text-[#E6EDF7]" style={{ lineHeight: 1.2, fontFamily: 'var(--font-space-grotesk), "Space Grotesk", ui-sans-serif, sans-serif' }}>Services and pricing</h2>
              <p className="mt-3 text-[16px] leading-[1.6] text-[#93A4BC]">Choose the lane that fits your work. Every brief is reviewed by a specialist before you pay.</p>
            </div>

            <div className="mt-8 overflow-x-auto">
              <table className="w-full min-w-[640px] border-collapse text-left">
                <thead>
                  <tr className="border-b border-[#1B2A40] text-[12px] font-semibold text-[#93A4BC]">
                    <th scope="col" className="py-3 pr-4 font-semibold">Service</th>
                    <th scope="col" className="py-3 pr-4 font-semibold">What it covers</th>
                    <th scope="col" className="py-3 pr-4 font-semibold">Starting price</th>
                    <th scope="col" className="py-3 font-semibold">Typical turnaround</th>
                  </tr>
                </thead>
                <tbody className="text-[14px]">
                  {lanes.map((lane) => (
                    <tr key={lane.name} className="border-b border-[#1B2A40] align-top">
                      <th scope="row" className="py-4 pr-4 font-semibold text-[#E6EDF7]">
                        <a href={lane.href} className="rounded-[2px] underline decoration-transparent underline-offset-4 transition-colors hover:text-[#22D3EE] hover:decoration-[#22D3EE]/50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]">
                          {lane.name}
                        </a>
                      </th>
                      <td className="py-4 pr-4 leading-[1.6] text-[#93A4BC]">{lane.covers}</td>
                      <td className="py-4 pr-4 font-mono text-[#E6EDF7]" style={{ fontFamily: 'var(--font-ibm-plex-mono), "IBM Plex Mono", ui-monospace, monospace' }}>{lane.price}</td>
                      <td className="py-4 leading-[1.6] text-[#93A4BC]">{lane.turnaround}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-4 text-[12px] leading-[1.6] text-[#93A4BC]">Prices are starting rates. Your confirmed quote depends on scope, deadline and complexity.</p>
          </div>
        </section>

        <section aria-labelledby="process-heading" className="border-t border-[#1B2A40]">
          <div className="mx-auto max-w-[1200px] px-5 py-12 lg:px-8 lg:py-16">
            <div className="grid gap-10 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)] lg:gap-12">
              <div className="max-w-[60ch]">
                <h2 id="process-heading" className="text-[32px] font-semibold tracking-[-0.02em] text-[#E6EDF7]" style={{ lineHeight: 1.2, fontFamily: 'var(--font-space-grotesk), "Space Grotesk", ui-sans-serif, sans-serif' }}>How it works</h2>
                <p className="mt-3 text-[16px] leading-[1.6] text-[#93A4BC]">Three steps, with a real person reviewing your brief before any payment is requested.</p>

                <div className="mt-8 border border-[#1B2A40] bg-[#0E1726]">
                  <div className="border-b border-[#1B2A40] px-5 py-4">
                    <p className="text-[12px] font-semibold text-[#93A4BC]">Example ticket</p>
                    <p className="mt-2 text-[20px] font-semibold text-[#E6EDF7]" style={{ fontFamily: 'var(--font-space-grotesk), "Space Grotesk", ui-sans-serif, sans-serif', lineHeight: 1.2 }}>Ticket GN-4821</p>
                  </div>
                  <dl className="divide-y divide-[#1B2A40] text-[14px]">
                    <div className="flex items-center justify-between gap-4 px-5 py-3">
                      <dt className="text-[#93A4BC]">Service</dt>
                      <dd className="text-[#E6EDF7]">Literature review guidance</dd>
                    </div>
                    <div className="flex items-center justify-between gap-4 px-5 py-3">
                      <dt className="text-[#93A4BC]">Quote</dt>
                      <dd className="font-mono text-[#E6EDF7]" style={{ fontFamily: 'var(--font-ibm-plex-mono), "IBM Plex Mono", ui-monospace, monospace' }}>GHS 160</dd>
                    </div>
                    <div className="flex items-center justify-between gap-4 px-5 py-3">
                      <dt className="text-[#93A4BC]">Turnaround</dt>
                      <dd className="text-[#E6EDF7]">5 days</dd>
                    </div>
                    <div className="flex items-center justify-between gap-4 px-5 py-3">
                      <dt className="text-[#93A4BC]">Status</dt>
                      <dd className="text-[#22D3EE]">Specialist assigned</dd>
                    </div>
                  </dl>
                  <div className="border-t border-[#1B2A40] px-5 py-4">
                    <a href="/track" className="inline-flex min-h-[44px] items-center rounded-[6px] text-[14px] font-semibold text-[#22D3EE] underline decoration-[#22D3EE]/40 underline-offset-4 transition-colors hover:decoration-[#22D3EE] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]">
                      Track a ticket
                    </a>
                  </div>
                </div>
              </div>

              <ol className="m-0 list-none space-y-0 border-t border-[#1B2A40] p-0">
                {steps.map((step) => (
                  <li key={step.number} className="grid grid-cols-[40px_minmax(0,1fr)] gap-4 border-b border-[#1B2A40] py-5">
                    <div className="flex size-10 items-center justify-center border border-[#1B2A40] bg-[#0E1726] font-mono text-[14px] text-[#22D3EE]" style={{ fontFamily: 'var(--font-ibm-plex-mono), "IBM Plex Mono", ui-monospace, monospace' }}>
                      {step.number}
                    </div>
                    <div>
                      <h3 className="text-[20px] font-semibold text-[#E6EDF7]" style={{ lineHeight: 1.2, fontFamily: 'var(--font-space-grotesk), "Space Grotesk", ui-sans-serif, sans-serif' }}>{step.title}</h3>
                      <p className="mt-2 max-w-[60ch] text-[14px] leading-[1.6] text-[#93A4BC]">{step.detail}</p>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </section>

        <section aria-labelledby="start-heading" className="border-t border-[#1B2A40]">
          <div className="mx-auto flex max-w-[1200px] flex-col gap-5 px-5 py-12 lg:flex-row lg:items-end lg:justify-between lg:px-8 lg:py-16">
            <div className="max-w-[60ch]">
              <h2 id="start-heading" className="text-[32px] font-semibold tracking-[-0.02em] text-[#E6EDF7]" style={{ lineHeight: 1.2, fontFamily: 'var(--font-space-grotesk), "Space Grotesk", ui-sans-serif, sans-serif' }}>Ready when you are</h2>
              <p className="mt-3 text-[16px] leading-[1.6] text-[#93A4BC]">Send your brief and get a confirmed GHS quote from a specialist. No deposit before the quote.</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <a href="/intake" className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] bg-[#22D3EE] px-5 py-3 text-[14px] font-semibold text-[#060B14] transition-colors hover:bg-[#67E8F9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]">Start a brief</a>
              <a href="https://wa.me/233206478727" className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-[#1B2A40] px-5 py-3 text-[14px] font-semibold text-[#E6EDF7] transition-colors hover:border-[#22D3EE] hover:text-[#22D3EE] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]">Message us on WhatsApp</a>
            </div>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
