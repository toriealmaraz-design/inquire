'use client'

import { useRouter } from 'next/navigation'
import { ArrowRight } from 'lucide-react'
import { IntakeShell } from '@/components/intake/intake-shell'
import { BriefCopilot } from '@/components/intake/brief-copilot'
import { FileManifest } from '@/components/intake/file-manifest'
import { useIntake } from '../provider'

export default function IntakeBriefPage() {
  const router = useRouter()
  const {
    title, setTitle, brief, setBrief, error, setError,
    contact, setContact,
  } = useIntake()

  const next = () => {
    if (!title.trim() || !brief.trim()) {
      setError('Add a short consultation title and describe what you need before continuing.')
      return
    }
    setError('')
    router.push('/intake/dispatch')
  }

  return (
    <IntakeShell current={2} title="Brief and files" subtitle="Tell us what good looks like">
      <label htmlFor="intake-title" className="text-sm font-semibold text-[#F8FAFC]">Consultation title</label>
      <input id="intake-title" value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} placeholder="For example: Review my market research methodology" aria-invalid={Boolean(error) && !title.trim()} className="portal-input mt-3 h-12 w-full text-sm" />

      <p className="mt-3 text-xs text-[#94A3B8]">Consultation goals and context</p>
      <textarea id="intake-brief" value={brief} onChange={(event) => setBrief(event.target.value)} maxLength={800} placeholder="Describe your goals, what you have tried, and what you would like to understand or improve" aria-invalid={Boolean(error) && !brief.trim()} className="portal-input mt-3 min-h-[120px] w-full resize-y p-3 text-sm leading-relaxed" />

      <BriefCopilot />
      <FileManifest />
      {error && <p role="alert" className="mt-4 rounded-xl border border-rose-300/30 bg-rose-300/10 px-4 py-3 text-sm text-rose-200">{error}</p>}

      <button onClick={next} className="portal-focus mt-6 flex h-10 w-full items-center justify-center gap-2 rounded-xl bg-[#00F0FF] font-bold text-[#060B14] transition hover:bg-[#F8FAFC]">
        Continue to dispatch <ArrowRight className="size-4" />
      </button>
    </IntakeShell>
  )
}
