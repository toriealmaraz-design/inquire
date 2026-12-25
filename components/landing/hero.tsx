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
      className="landing-glass landing-frame rounded-2xl p-5 shadow-[0_40px_100px_-44px_rgba(2,12,27,0.95)] sm:p-7"
    >
      <div className="flex items-start justify-between gap-4 border-b border-landing-line/70 pb-5">
        <div>
          <div className="flex items-center gap-2">
            <span className="flex gap-1.5" aria-hidden="true">
              <span className="size-1.5 rounded-full bg-landing-line-strong/70" />
              <span className="size-1.5 rounded-full bg-landing-line-strong/50" />
              <span className="size-1.5 rounded-full bg-landing-line-strong/30" />
            </span>
            <p className="font-mono text-[10px] uppercase tracking-[0.24em] text-landing-subtle">
              Operations Console <span className="mx-1 text-landing-subtle/40">/</span> Live Demo
            </p>
          </div>
          <p className="mt-3 font-mono text-2xl font-bold tracking-tight text-landing-ink sm:text-[1.85rem]">
            AC-2612-001
          </p>
        </div>
        <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full border border-landing-cyan/25 bg-landing-cyan/[0.07] px-2.5 py-1 text-[11px] font-medium text-landing-cyan shadow-[inset_0_1px_0_rgba(232,238,245,0.06)]">
          <span className="size-1.5 rounded-full bg-landing-cyan shadow-[0_0_10px_2px_rgba(34,211,238,0.55)] motion-safe:animate-pulse" aria-hidden="true" />
          {current.badge}
        </span>
      </div>

      <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-landing-line/80 bg-landing-bg/70 px-4 py-3.5 shadow-[inset_0_1px_0_rgba(232,238,245,0.03)]">
        <div>
          <p className="text-[11px] uppercase tracking-[0.14em] text-landing-subtle">Target delivery</p>
          <p className="mt-1 text-sm font-medium text-landing-ink">Fri 25 Dec, 5:00 PM GMT</p>
        </div>
        <span className="rounded-md bg-landing-cyan/[0.07] px-2.5 py-1 font-mono text-xs font-semibold tabular-nums tracking-tight text-landing-cyan ring-1 ring-landing-cyan/15 sm:text-[13px]">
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

      <div className="mt-5 grid grid-cols-3 gap-2 border-t border-landing-line/70 pt-4">
        <div className="rounded-xl border border-landing-line/70 bg-landing-bg/50 px-2 py-3 text-center">
          <p className="font-mono text-base font-bold tracking-tight text-landing-green">0</p>
          <p className="mt-1 text-[11px] text-landing-subtle">Exposed phones</p>
        </div>
        <div className="rounded-xl border border-landing-line/70 bg-landing-bg/50 px-2 py-3 text-center">
          <p className="font-mono text-base font-bold tracking-tight text-landing-cyan">GHS</p>
          <p className="mt-1 text-[11px] text-landing-subtle">Upfront quotes</p>
        </div>
        <div className="rounded-xl border border-landing-line/70 bg-landing-bg/50 px-2 py-3 text-center">
          <p className="font-mono text-base font-bold tracking-tight text-landing-ink">2×</p>
          <p className="mt-1 text-[11px] text-landing-subtle">Revisions</p>
        </div>
      </div>
    </aside>
  )
}

export function Hero({ onStartBrief }: { onStartBrief: () => void }) {
  return (
    <section aria-labelledby="hero-title" className="landing-hero-glow relative isolate overflow-hidden border-b border-landing-line/70 py-16 sm:py-24 lg:py-28">
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <ShaderGradient />
      </div>
      <div className="landing-hero-veil pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className="landing-hero-grid pointer-events-none absolute inset-0" aria-hidden="true" />
      <div className={`relative ${CONTAINER} grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14`}>
        <div className="lg:col-span-6">
          <div className="mb-7 inline-flex items-center gap-2.5 rounded-full border border-landing-line bg-landing-surface/45 px-3.5 py-1.5 shadow-[inset_0_1px_0_rgba(232,238,245,0.08)] backdrop-blur-md">
            <span className="relative flex size-2" aria-hidden="true">
              <span className="absolute inline-flex size-full rounded-full bg-landing-cyan/70 motion-safe:animate-ping" />
              <span className="relative inline-flex size-2 rounded-full bg-landing-cyan shadow-[0_0_10px_2px_rgba(34,211,238,0.45)]" />
            </span>
            <span className="font-mono text-[11px] uppercase tracking-[0.24em] text-landing-muted">
              Ghana <span className="mx-1.5 text-landing-subtle/70">·</span> Assignment Assistance
            </span>
          </div>

          <h1
            id="hero-title"
            className="max-w-[11ch] font-display text-[2.9rem] font-bold leading-[0.98] tracking-[-0.035em] text-landing-ink [text-wrap:balance] sm:max-w-none sm:text-6xl lg:text-[4.25rem]"
          >
            Serious work.
            <br />
            <span className="landing-text-gradient">Right specialist.</span>
          </h1>
          <p className="mt-6 max-w-lg text-[15px] leading-7 text-landing-muted sm:text-[17px] sm:leading-8">
            Zero exposed phone numbers and anonymized specialist routing—get transparent GHS quotes and live ticket
            tracking without group-chat spam.
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <button type="button" onClick={onStartBrief} className={PRIMARY_BUTTON}>
              Start a brief <ArrowRight className="size-4 transition duration-300 group-hover:translate-x-0.5" aria-hidden="true" />
            </button>
            <Link href="/track" className={SECONDARY_BUTTON}>
              Track a ticket
            </Link>
          </div>

          <ul className="mt-9 flex flex-wrap gap-x-5 gap-y-2.5" aria-label="Service guarantees">
            {TRUST_PILLS.map((pill) => (
              <li
                key={pill}
                className="inline-flex items-center gap-2 text-[13px] text-landing-muted"
              >
                <span className="flex size-4 items-center justify-center rounded-full bg-landing-cyan/10 ring-1 ring-landing-cyan/25" aria-hidden="true">
                  <span className="size-1 rounded-full bg-landing-cyan" />
                </span>
                <span className="tracking-[0.01em]">{pill}</span>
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
