'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { ArrowRight } from 'lucide-react'
import { ShaderGradient } from '@/components/shader-gradient'
import { CONTAINER, PRIMARY_BUTTON, SECONDARY_BUTTON } from './styles'

const TRUST_PILLS = ['No group-chat spam', 'Anonymized briefs', 'Quote before payment']

const CONSOLE_STAGES = {
  1: {
    label: 'Brief received',
    desc: 'Brief received: draft saved locally with zero phone numbers.',
    width: 33,
    badge: 'Brief received',
  },
  2: {
    label: 'Specialist routing',
    desc: 'Specialist routing: identity stripped before matching a vetted lane specialist.',
    width: 66,
    badge: 'Specialist routing',
  },
  3: {
    label: 'Quote confirmation',
    desc: 'Quote confirmation: GHS estimate ready before Paystack checkout.',
    width: 100,
    badge: 'Quote confirmation',
  },
} as const

type ConsoleStage = keyof typeof CONSOLE_STAGES

function formatCountdown(totalSeconds: number) {
  const days = Math.floor(totalSeconds / 86400)
  const hours = String(Math.floor((totalSeconds % 86400) / 3600)).padStart(2, '0')
  const minutes = String(Math.floor((totalSeconds % 3600) / 60)).padStart(2, '0')
  const seconds = String(totalSeconds % 60).padStart(2, '0')
  return `in ${days}d ${hours}h ${minutes}m ${seconds}s`
}

function OperationsConsole() {
  const [stage, setStage] = useState<ConsoleStage>(2)
  const [remaining, setRemaining] = useState(86_400 + 3 * 3600 + 14 * 60 + 28)

  useEffect(() => {
    const interval = setInterval(() => setRemaining((value) => (value > 0 ? value - 1 : 0)), 1000)
    return () => clearInterval(interval)
  }, [])

  const current = CONSOLE_STAGES[stage]

  const handleTabKeys = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'ArrowRight' && event.key !== 'ArrowLeft') return
    event.preventDefault()
    const nextStage = (event.key === 'ArrowRight' ? (stage % 3) + 1 : ((stage + 1) % 3) + 1) as ConsoleStage
    setStage(nextStage)
    const tabs = event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]')
    tabs[nextStage - 1]?.focus()
  }

  return (
    <aside
      aria-label="Operations Console live demo"
      className="landing-glass landing-frame rounded-2xl p-5 shadow-[0_40px_90px_-40px_rgba(2,12,27,0.95)] sm:p-6"
    >
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-landing-cyan">
            Operations Console · Live Demo
          </p>
          <p className="mt-1 font-mono text-2xl font-bold tracking-tight text-landing-ink sm:text-[1.75rem]">
            AC-2612-001
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-landing-cyan/30 bg-gradient-to-r from-landing-cyan/15 to-landing-blue/15 px-2.5 py-1 text-xs font-medium text-landing-cyan">
          <span className="size-1.5 rounded-full bg-landing-cyan shadow-[0_0_10px_2px_rgba(34,211,238,0.6)] motion-safe:animate-pulse" aria-hidden="true" />
          {current.badge}
        </span>
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-landing-line bg-landing-bg/80 px-4 py-3">
        <div>
          <p className="text-xs text-landing-subtle">Target delivery</p>
          <p className="mt-0.5 text-sm font-medium text-landing-ink">Fri 25 Dec, 5:00 PM GMT</p>
        </div>
        <span className="font-mono text-xs font-semibold tabular-nums text-landing-cyan sm:text-sm">
          {formatCountdown(remaining)}
        </span>
      </div>

      <div
        role="tablist"
        aria-label="Operations Console pipeline"
        onKeyDown={handleTabKeys}
        className="mt-4 grid grid-cols-3 gap-2"
      >
        {([1, 2, 3] as const).map((value) => {
          const item = CONSOLE_STAGES[value]
          const active = value === stage
          return (
            <button
              key={value}
              type="button"
              role="tab"
              id={`console-tab-${value}`}
              aria-selected={active}
              aria-controls="console-panel"
              tabIndex={active ? 0 : -1}
              data-active={active}
              onClick={() => setStage(value)}
              className="landing-console-tab rounded-lg border border-landing-line bg-landing-bg/60 px-2 py-2.5 text-center font-mono text-xs text-landing-muted transition hover:text-landing-ink"
            >
              {item.label}
            </button>
          )
        })}
      </div>

      <div
        id="console-panel"
        role="tabpanel"
        aria-labelledby={`console-tab-${stage}`}
        className="mt-4 space-y-2.5"
      >
        <p aria-live="polite" className="min-h-10 text-sm leading-relaxed text-landing-muted">
          {current.desc}
        </p>
        <div
          role="progressbar"
          aria-label="Operations Console stage progress"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={current.width}
          className="h-1.5 w-full overflow-hidden rounded-full bg-landing-line"
        >
          <div
            className="h-full rounded-full bg-gradient-to-r from-landing-cyan to-landing-blue transition-[width] duration-300"
            style={{ width: `${current.width}%` }}
          />
        </div>
      </div>

      <div className="mt-4 grid grid-cols-3 gap-2 border-t border-landing-line pt-3">
        <div className="rounded-lg border border-landing-line bg-landing-bg/60 px-2 py-2 text-center">
          <p className="font-mono text-base font-bold text-landing-green">0</p>
          <p className="text-xs text-landing-subtle">Exposed phones</p>
        </div>
        <div className="rounded-lg border border-landing-line bg-landing-bg/60 px-2 py-2 text-center">
          <p className="font-mono text-base font-bold text-landing-cyan">GHS</p>
          <p className="text-xs text-landing-subtle">Upfront quotes</p>
        </div>
        <div className="rounded-lg border border-landing-line bg-landing-bg/60 px-2 py-2 text-center">
          <p className="font-mono text-base font-bold text-landing-ink">2x</p>
          <p className="text-xs text-landing-subtle">Revisions</p>
        </div>
      </div>
    </aside>
  )
}

export function Hero({ onStartBrief }: { onStartBrief: () => void }) {
  return (
    <section aria-labelledby="hero-title" className="landing-hero-glow relative isolate overflow-hidden border-b border-landing-line py-14 sm:py-20 lg:py-24">
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <ShaderGradient />
      </div>
      <div className="landing-hero-veil pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="landing-hero-grid pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className={`relative ${CONTAINER} grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-12`}>
        <div className="lg:col-span-6">
          <div className="mb-5 inline-flex items-center gap-2 rounded-full border border-landing-cyan/25 bg-landing-cyan/5 px-3 py-1">
            <span className="size-1.5 rounded-full bg-landing-cyan motion-safe:animate-pulse" aria-hidden="true" />
            <span className="font-mono text-xs uppercase tracking-[0.2em] text-landing-cyan">
              Ghana · Assignment Assistance
            </span>
          </div>

          <h1
            id="hero-title"
            className="font-display text-[2.6rem] font-bold leading-[1.04] tracking-tight text-landing-ink sm:text-5xl lg:text-[3.6rem]"
          >
            Serious work.
            <br />
            <span className="landing-text-gradient">Right specialist.</span>
          </h1>
          <p className="mt-5 max-w-md text-sm leading-relaxed text-landing-muted sm:text-base">
            Zero exposed phone numbers and anonymized specialist routing—get transparent GHS quotes and live ticket
            tracking without group-chat spam.
          </p>

          <div className="mt-7 flex flex-wrap items-center gap-3">
            <button type="button" onClick={onStartBrief} className={PRIMARY_BUTTON}>
              Start a brief <ArrowRight className="size-4" aria-hidden="true" />
            </button>
            <Link href="/track" className={SECONDARY_BUTTON}>
              Track a ticket
            </Link>
          </div>

          <ul className="mt-7 flex flex-wrap gap-2" aria-label="Service guarantees">
            {TRUST_PILLS.map((pill) => (
              <li
                key={pill}
                className="inline-flex items-center gap-1.5 rounded-full border border-landing-line bg-landing-surface/70 px-3 py-1.5 text-xs text-landing-muted"
              >
                <span className="size-1.5 rounded-full bg-landing-cyan" aria-hidden="true" />
                {pill}
              </li>
            ))}
          </ul>
        </div>

        <div className="lg:col-span-6">
          <OperationsConsole />
        </div>
      </div>
    </section>
  )
}
