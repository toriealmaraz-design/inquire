'use client'

import { useEffect, useState } from 'react'
import { Check, Circle, Sparkles } from 'lucide-react'
import { useIntake } from '@/app/intake/provider'

const MAX_BRIEF = 1600

/** Live scope guidance inside the brief step. Deterministic — no backend calls. */
export function BriefCopilot({ minimal = false } = {}) {
  const { title, brief, contact, file, quote, hydrated, setBrief } = useIntake()
  const [saved, setSaved] = useState(true)

  useEffect(() => {
    if (!hydrated) return
    setSaved(false)
    const timer = window.setTimeout(() => setSaved(true), 450)
    return () => window.clearTimeout(timer)
  }, [title, brief, file, hydrated])

  if (minimal) {
    // Single check: brief must have minimum context
    const hasMinimalContext = brief?.trim().length >= 40
    return (
      <div className="rounded-xl border border-[rgba(0,0,0,0.3)] bg-[#0E0E10] p-3 mb-4 text-xs">
        <p className="text-[10px] font-bold uppercase tracking-[.16em] text-[var(--c4)]" title="Minimum requirements">Scope Checklist</p>
        <p className="mt-1 text-[10px] text-[#C9DFE8]">{hasMinimalContext ? '✓ Sufficient context provided' : 'Add 40+ characters for context (goals, background, constraints)'}</p>
      </div>
    )
  }

  const checks = [
    { label: 'Clear title', done: title.trim().length >= 8, hint: 'Name the work in a few words' },
    { label: 'Real context', done: brief.trim().length >= 40, hint: 'Goals, background and constraints' },
  ]
  const score = Math.round((checks.filter((check) => check.done).length / checks.length) * 100)

  return (
    <div className="rounded-2xl border border-[rgba(0,0,0,0.3)] bg-[#0E0E10] p-5 mb-6">
      <div className="flex items-center gap-3 mb-4">
        <Sparkles className="size-4 text-[var(--c4)]" />
        <span className="text-sm font-semibold text-[var(--ice)]">Scope Checklist</span>
      </div>
      <p className="text-xs text-[#C9DFE8] mb-3">Minimum requirements for submission:</p>
      <dl className="space-y-1 text-xs text-[#C9DFE8]">
        {checks.map((check) => (
          <div key={check.label} className="flex items-center gap-2">
            <span className={check.done ? 'text-[var(--c4)]' : 'text-[#C9DFE8]'} size-2>
              {check.done ? '✓' : ''}
            </span>
            <span className="flex-1">{check.label}: {check.done ? '✓' : check.hint}</span>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm text-[#C9DFE8]">
        Score: {score}%{' '}
        <Sparkles className="inline text-[var(--c4)]" />{' '}
        {score >= 80 ? 'Ready to submit' : 'Add more detail'}
      </p>
    </div>
  )
}