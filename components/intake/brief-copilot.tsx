'use client'

import { useEffect, useState } from 'react'
import { Check, Circle, Paperclip, Sparkles } from 'lucide-react'
import { useIntake } from '@/app/intake/provider'

const MAX_BRIEF = 1600

/** Live scope guidance inside the brief step. Deterministic — no backend calls. */
export function BriefCopilot() {
  const { title, brief, contact, file, quote, hydrated, setBrief } = useIntake()
  const [saved, setSaved] = useState(true)

  useEffect(() => {
    if (!hydrated) return
    setSaved(false)
    const timer = window.setTimeout(() => setSaved(true), 450)
    return () => window.clearTimeout(timer)
  }, [title, brief, file, hydrated])

  const checks = [
    { label: 'Clear title', done: title.trim().length >= 8, hint: 'Name the work in a few words' },
    { label: 'Real context', done: brief.trim().length >= 40, hint: 'Goals, background and constraints' },
    { label: 'Source material', done: Boolean(file), hint: 'Attach files if they help' },
    { label: 'Contact detail', done: contact.trim().length > 0, hint: 'Added on the next step' },
  ]
  const score = Math.round((checks.filter((check) => check.done).length / checks.length) * 100)

  return (
    <div className="rounded-2xl border border-[rgba(0,0,0,0.3)] bg-[#0E0E10] p-5 mb-6">
      <div className="flex items-center gap-3 mb-4">
        <Sparkles className="size-4 text-[#00F0FF]" />
        <span className="text-sm font-semibold text-[#F8FAFC]">Scope Checklist</span>
      </div>
      <p className="text-xs text-[#94A3B8] mb-3">Minimum requirements for submission:</p>
      <dl className="space-y-1 text-xs text-[#94A3B8]">
        {checks.map((check) => (
          <div key={check.label} className="flex items-center gap-2">
            <span className={check.done ? 'text-[#00F0FF]' : 'text-[#94A3B8]'} size-2>
              {check.done ? '<Check />' : ''}
            </span>
            <span className="flex-1">{check.label}: {check.done ? '✓' : check.hint}</span>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-sm text-[#94A3B8]">
        Score: {score}%{' '}
        <Sparkles className="inline text-[#00F0FF]" />{' '}
        {score >= 80 ? 'Ready to submit' : 'Add more detail'}
      </p>
    </div>
  )
}
