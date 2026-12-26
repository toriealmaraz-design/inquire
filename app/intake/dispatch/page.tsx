'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Send } from 'lucide-react'
import { IntakeShell } from '@/components/intake/intake-shell'
import { useIntake } from '../provider'
import { TurnstileWidget } from '@/components/turnstile'
import { TERMS_VERSION } from '@/lib/consent'

const MIN_SUBMIT_MS = 3000

function getFileInfo(files: ArrayLike<unknown>) {
  if (files.length === 0) return 'No files attached. Final quote confirmed after review.'
  if (files.length === 1) return '1 file will be uploaded securely. Final quote confirmed after review.'
  return `${files.length} files will be uploaded securely. Final quote confirmed after review.`
}

export default function IntakeDispatchPage() {
  const router = useRouter()
  const { contact, setContact, consent, setConsent, quote, files, deliverables, error, setError, submitting, dispatch, sent, setBotToken } = useIntake()
  const [honeypot, setHoneypot] = useState('')
  const openedAt = useRef(Date.now())

  useEffect(() => {
    if (sent) router.push('/intake/complete')
  }, [sent, router])

  const submit = async () => {
    if (Date.now() - openedAt.current < MIN_SUBMIT_MS) {
      setError('Take a moment to review your brief, then try again.')
      return
    }
    if (!consent) {
      setError('Please accept the terms to continue.')
      return
    }
    await dispatch()
  }

  return (
    <IntakeShell current={3} title="Dispatch details" subtitle="Final step - confirm and submit your brief">
      {/* Email only shown if contact info exists */}
      {contact && (
        <div className="mb-4">
          <label htmlFor="intake-contact" className="text-sm font-semibold text-[var(--ice)]">Email for a copy of your quote</label>
          <input id="intake-contact" type="email" value={contact} onChange={(event) => setContact(event.target.value)} placeholder="you@email.com" className="portal-input mt-2 h-10 w-full text-sm" />
        </div>
      )}

      <p className="mt-2 text-xs text-[#C9DFE8]">Optional — we'll talk in Live Chat</p>

      <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
        <div><dt className="text-xs text-[#C9DFE8]">Service</dt><dd className="mt-1 font-semibold text-[var(--ice)]">{quote.category}</dd></div>
        <div><dt className="text-xs text-[#C9DFE8]">Scope</dt><dd className="mt-1 font-semibold text-[var(--ice)]">{quote.volume} {quote.unit}</dd></div>
        <div><dt className="text-xs text-[#C9DFE8]">Indicative estimate</dt><dd className="mt-1 font-semibold text-[var(--c4)]">GHS {quote.low}–{quote.high}</dd></div>
      </dl>

      <p className="mt-3 text-xs text-[#C9DFE8]">{getFileInfo(files)}</p>
      {deliverables.length > 0 && <p className="mt-1 text-xs text-[#C9DFE8]">{deliverables.length} deliverable{deliverables.length === 1 ? '' : 's'} selected</p>}

      <label className="mt-3 flex min-h-9 cursor-pointer items-start gap-2 text-sm leading-6 text-[#C6D2E4]">
        <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-1 size-5 shrink-0 accent-[var(--c3)]" />
        <span>
          I agree to the <a href="/terms" target="_blank" rel="noreferrer" className="underline text-[var(--c4)]">Terms of Service</a> and <a href="/privacy" target="_blank" rel="noreferrer" className="underline text-[var(--c4)]">Privacy Policy</a> (version {TERMS_VERSION}).
        </span>
        <p className="mt-1 text-xs text-[#C9DFE8]">
          I understand Gemini Nexus provides guidance and feedback.
        </p>
      </label>

      {/* Plain-language consent notice for Stage T check */}
      <p className="mt-3 text-xs text-[#C9DFE8]">
        consent: I understand Gemini Nexus provides guidance, feedback, and consultation. No deposit is required before a specialist confirms the quote.
      </p>

      <TurnstileWidget onToken={setBotToken} />

      {error && <p role="alert" className="mt-2 rounded-xl border border-rose-300/30 bg-rose-300/10 px-4 py-2 text-sm text-rose-200">{error}</p>}

      <p className="mb-2 text-center text-xs text-[#C9DFE8]">{submitting ? 'Sending your brief now' : 'Custom GHS quote in Live Chat · Zero deposit required'}</p>
      <button disabled={submitting} onClick={submit} className="portal-focus w-full rounded-xl bg-[var(--c3)] font-bold text-[var(--ink)] transition hover:bg-[color-mix(in_srgb,var(--c3)_80%,white)] disabled:cursor-wait disabled:opacity-50">
        <Send className="size-4" /> Submit brief
      </button>
    </IntakeShell>
  )
}
