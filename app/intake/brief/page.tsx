'use client'

import { useRouter } from 'next/navigation'
import { ArrowRight } from 'lucide-react'
import { IntakeShell } from '@/components/intake/intake-shell'
import { BriefCopilot } from '@/components/intake/brief-copilot'
import { useIntake } from '../provider'

export default function IntakeBriefPage() {
  const router = useRouter()
  const { title, setTitle, brief, setBrief, error, setError } = useIntake()

  const next = () => {
    if (!brief.trim()) {
      setError('Describe your project in a few sentences — this helps us match you with the right specialist.')
      return
    }
    setError('')
    router.push('/intake/dispatch')
  }

  // Derive a short title from the first sentence of the brief
  const derivedTitle = title || brief.trim().split('.')[0].substring(0, 80)

  return (
    <IntakeShell current={2} title="Brief and files" subtitle="Tell us what good looks like">
      {/* Single natural language input - title derived from brief */}
      <label htmlFor="intake-brief" className="text-sm font-semibold text-[var(--ice)]">Describe your project</label>
      <textarea
        id="intake-brief"
        value={brief}
        onChange={(event) => setBrief(event.target.value)}
        maxLength={800}
        placeholder="For example: I need help reviewing my market research methodology and identifying gaps in my analysis. The goal is to understand what customers really want..."
        aria-invalid={Boolean(error) && !brief.trim()}
        className="portal-input mt-3 h-40 w-full text-sm resize-y leading-relaxed border-yellow-500/20 focus:border-[var(--c3)]"
      />

      <p className="mt-2 text-xs text-[#C9DFE8]">{derivedTitle ? `Title derived: "${derivedTitle}…"` : ''}</p>

      <BriefCopilot minimal />
      {error && <p role="alert" className="mt-4 rounded-xl border border-rose-300/30 bg-rose-300/10 px-4 py-3 text-sm text-rose-200">{error}</p>}

      <button onClick={next} className="portal-focus mt-4 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[var(--c3)] font-bold text-[var(--ink)] transition hover:bg-[color-mix(in_srgb,var(--c3)_80%,white)]">
        Continue to dispatch <ArrowRight className="size-4" />
      </button>
    </IntakeShell>
  )
}