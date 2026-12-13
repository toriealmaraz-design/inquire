'use client'

import { useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Check, Send } from 'lucide-react'
import { IntakeShell } from '@/components/intake/intake-shell'
import { formatFileSize } from '@/components/intake/file-manifest'
import { useIntake } from '../provider'
import { TERMS_VERSION } from '@/lib/consent'
import { TurnstileWidget } from '@/components/turnstile'

const MIN_SUBMIT_MS = 3000

export default function IntakeDispatchPage() {
  const router = useRouter()
  const { contact, setContact, consent, setConsent, quote, files, deliverables, error, setError, submitting, dispatch, sent, setBotToken } = useIntake()
  const [honeypot, setHoneypot] = useState('')
  const openedAt = useRef(Date.now())
  const totalBytes = files.reduce((sum, item) => sum + item.size, 0)

  useEffect(() => {
    if (sent) router.push('/intake/complete')
  }, [sent, router])

  const submit = async () => {
    // Bot checks stay client-side: nothing about the honeypot or timing reaches the API.
    if (honeypot.trim()) {
      setError('We could not send that request. Please refresh the page and try again.')
      return
    }
    if (Date.now() - openedAt.current < MIN_SUBMIT_MS) {
      setError('That was a little too quick. Take a moment to review your brief, then try again.')
      return
    }
    if (!consent) {
      setError('Please accept the terms and privacy policy to continue.')
      return
    }
    await dispatch()
  }

  return (
    <IntakeShell current={3} title="Dispatch details" subtitle="Last step. We include your selected scope and estimate with the brief, then a specialist confirms the final quote. No deposit is required.">
      <label htmlFor="intake-contact" className="text-sm font-semibold text-[#F8FAFC]">Email for a copy of your quote (optional)</label>
      <input id="intake-contact" type="email" value={contact} onChange={(event) => setContact(event.target.value)} placeholder="you@email.com" className="portal-input mt-3 h-12 w-full px-4 text-sm" />
      <p className="mt-2 text-xs text-[#94A3B8]">Optional — we’ll talk in Live Chat. Add an email only if you’d like a copy of your quote.</p>

      <div aria-hidden="true" className="pointer-events-none absolute left-[-9999px] top-0 h-0 w-0 overflow-hidden opacity-0">
        <label htmlFor="intake-website">Website</label>
        <input id="intake-website" name="website" type="text" tabIndex={-1} autoComplete="off" value={honeypot} onChange={(event) => setHoneypot(event.target.value)} />
      </div>

      <div className="portal-glass mt-6 rounded-2xl p-5">
        <p className="text-xs font-bold uppercase tracking-[.16em] text-[#00F0FF]">Ready to send</p>
        <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-3">
          <div><dt className="text-xs text-[#94A3B8]">Service</dt><dd className="mt-1 font-semibold text-[#F8FAFC]">{quote.category}</dd></div>
          <div><dt className="text-xs text-[#94A3B8]">Scope</dt><dd className="mt-1 font-semibold text-[#F8FAFC]">{quote.volume} {quote.unit}</dd></div>
          <div><dt className="text-xs text-[#94A3B8]">Indicative estimate</dt><dd className="mt-1 font-semibold text-[#00F0FF]">GHS {quote.low}–{quote.high}</dd></div>
        </dl>
        <p className="mt-4 flex items-center gap-2 text-xs text-[#94A3B8]"><Check className="size-3.5 shrink-0 text-[#00F0FF]" /> {files.length ? `${files.length} file${files.length === 1 ? '' : 's'} (${formatFileSize(totalBytes)}) will be uploaded securely.` : 'No files attached.'} Final quote confirmed after review.</p>
        {deliverables.length > 0 && <p className="mt-2 text-xs text-[#94A3B8]">{deliverables.length} deliverable{deliverables.length === 1 ? '' : 's'} selected · included in your brief.</p>}
      </div>

      <label className="mt-6 flex min-h-11 cursor-pointer items-start gap-3 text-sm leading-6 text-[#C6D2E4]">
        <input type="checkbox" checked={consent} onChange={(event) => setConsent(event.target.checked)} className="mt-1 size-5 shrink-0 accent-[#00F0FF]" />
        <span>
          I agree to the <a href="/terms" target="_blank" rel="noreferrer" className="text-[#00F0FF] underline">Terms of Service</a> and{' '}
          <a href="/privacy" target="_blank" rel="noreferrer" className="text-[#00F0FF] underline">Privacy Policy</a> (version {TERMS_VERSION}).
        </span>
        <p className="mt-2 text-xs text-[#94A3B8]">
          I understand Gemini Nexus provides guidance and feedback, and that I will write and submit my own work.
        </p>
      </label>

      {error && <p role="alert" className="mt-4 rounded-xl border border-rose-300/30 bg-rose-300/10 px-4 py-3 text-sm text-rose-200">{error}</p>}

      <div className="mt-6"><TurnstileWidget onToken={setBotToken} /></div>

      <p className="mb-3 mt-8 text-center text-xs text-[#94A3B8]">{submitting ? 'Sending your brief now' : 'Custom GHS quote in Live Chat · Zero deposit required'}</p>
      <button disabled={submitting} onClick={submit} className="portal-focus flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-[#00F0FF] font-bold text-[#060B14] transition hover:bg-[#F8FAFC] disabled:cursor-wait disabled:opacity-50">
        <Send className="size-4" /> {submitting ? 'Sending now' : 'Submit brief'}
      </button>
    </IntakeShell>
  )
}
