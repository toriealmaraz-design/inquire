'use client'

import { useEffect, useState } from 'react'
import { BrandLogo } from '@/components/branding'

type Phase = 'loading' | 'leaving' | 'done'
const SEEN_KEY = 'gn_preloader_seen'

export function Preloader({ replayKey }: { replayKey: number }) {
  const [phase, setPhase] = useState<Phase>('done')
  const [count, setCount] = useState(0)
  const [progress, setProgress] = useState(0)

  useEffect(() => {
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    const seen = window.sessionStorage.getItem(SEEN_KEY) === '1'
    // Once per browser session, off for reduced motion and repeat visits.
    // Replay is only allowed when explicitly requested (replayKey > 0).
    if (reduced || (seen && replayKey === 0)) {
      setPhase('done')
      return
    }

    window.sessionStorage.setItem(SEEN_KEY, '1')
    setPhase('loading')
    setCount(0)
    setProgress(0)
    let value = 0
    let finishTimer: ReturnType<typeof setTimeout> | undefined
    let unmountTimer: ReturnType<typeof setTimeout> | undefined
    let hardTimer: ReturnType<typeof setTimeout> | undefined

    const finish = () => {
      clearInterval(interval)
      if (finishTimer) clearTimeout(finishTimer)
      finishTimer = setTimeout(() => {
        setPhase('leaving')
        unmountTimer = setTimeout(() => setPhase('done'), 280)
      }, 80)
    }

    const interval = setInterval(() => {
      value = Math.min(100, value + Math.floor(Math.random() * 18) + 20)
      setCount(value)
      setProgress(value)
      if (value >= 100) finish()
    }, 70)

    // Max 900ms total.
    hardTimer = setTimeout(() => {
      setCount(100)
      setProgress(100)
      finish()
    }, 900)

    return () => {
      clearInterval(interval)
      if (finishTimer) clearTimeout(finishTimer)
      if (unmountTimer) clearTimeout(unmountTimer)
      if (hardTimer) clearTimeout(hardTimer)
    }
  }, [replayKey])

  // Never hide server-rendered content: overlay only when active.
  if (phase === 'done') return null

  return (
    <div
      className="landing-preloader fixed inset-0 z-[100] flex flex-col items-center justify-center bg-landing-bg px-6"
      data-phase={phase}
      role="status"
      aria-label="Loading Gemini Nexus"
      aria-live="polite"
    >
      <div className="flex flex-col items-center">
        <div className="mb-6 flex size-16 items-center justify-center overflow-hidden rounded-2xl border border-landing-cyan/25 bg-landing-surface shadow-[0_0_44px_-6px_rgba(52,184,229,0.55)]">
          <BrandLogo width={56} height={56} className="size-14 object-cover" alt="" />
        </div>
        <div className="flex items-baseline gap-1 font-mono text-landing-ink">
          <span className="text-6xl font-medium tracking-tighter tabular-nums sm:text-7xl">
            {String(count).padStart(2, '0')}
          </span>
          <span className="text-base font-medium text-landing-cyan">%</span>
        </div>
        <div className="mt-5 h-0.5 w-52 overflow-hidden rounded-full bg-landing-line">
          <div
            className="h-full rounded-full bg-gradient-to-r from-landing-cyan to-landing-blue transition-[width] duration-100 ease-out"
            style={{ width: `${progress}%` }}
          />
        </div>
        <p className="mt-4 font-mono text-xs uppercase tracking-[0.28em] text-landing-subtle">
          Gemini Nexus
        </p>
      </div>
    </div>
  )
}

