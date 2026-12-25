'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Copy,
  FileText,
  Loader2,
  Paperclip,
  Send,
  X,
} from 'lucide-react'
import { createClient } from '@/lib/supabase/client'
import { GROWTH_ATTRIBUTION_KEY, parseAttribution, sanitizeAttribution, type GrowthAttribution } from '@/lib/growth-core'
import { idempotencyHeaders, newIdempotencyKey } from '@/lib/idempotency-key'
import { ModalShell } from './modal-shell'
import {
  DEADLINES,
  LANES,
  clampVolume,
  deadlineById,
  estimateGhs,
  laneById,
  type LaneId,
} from './data'
import {
  ACCEPTED_FILE_TYPES,
  MAX_FILE_BYTES,
  applyBriefSeed,
  buildTicketTitle,
  clearBriefDraft,
  emptyBriefDraft,
  formatFileSize,
  isAcceptedFileName,
  loadBriefDraft,
  readReferralCode,
  saveBriefDraft,
  type BriefDraft,
  type BriefSeed,
} from './brief-draft'
import { copyText } from './clipboard'
import { FIELD, PRIMARY_BUTTON, SECONDARY_BUTTON } from './styles'

type BriefModalProps = {
  initialStep: number
  seed?: BriefSeed
  onClose: () => void
  onToast: (message: string) => void
}

type ContactErrors = { name?: string; contact?: string }

const TOTAL_STEPS = 5
const stepTitle = 'font-display text-lg font-semibold tracking-tight text-landing-ink'
const optionBase =
  'flex w-full items-center justify-between gap-3 rounded-xl border px-4 py-3.5 text-left text-sm font-medium transition'
const optionIdle = 'border-landing-line bg-landing-bg text-landing-ink hover:border-landing-cyan/60'
const optionActive = 'border-landing-cyan bg-landing-cyan/10 text-landing-ink'

function ReviewRow({
  label,
  value,
  emphasis = false,
}: {
  label: string
  value: React.ReactNode
  emphasis?: boolean
}) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="shrink-0 text-landing-subtle">{label}</dt>
      <dd
        className={`min-w-0 break-words text-right ${
          emphasis ? 'font-mono font-semibold text-landing-cyan' : 'text-landing-ink'
        }`}
      >
        {value}
      </dd>
    </div>
  )
}

export function BriefModal({ initialStep, seed, onClose, onToast }: BriefModalProps) {
  const [draft, setDraft] = useState<BriefDraft>(() => applyBriefSeed(loadBriefDraft(), seed))
  const [step, setStep] = useState(() => Math.min(TOTAL_STEPS, Math.max(1, Math.trunc(initialStep) || 1)))
  const [file, setFile] = useState<File | null>(null)
  const [dragging, setDragging] = useState(false)
  const [fileError, setFileError] = useState('')
  const [error, setError] = useState('')
  const [contactErrors, setContactErrors] = useState<ContactErrors>({})
  const [submitting, setSubmitting] = useState(false)
  const [sent, setSent] = useState(false)
  const [ticketId, setTicketId] = useState('')
  const [referral] = useState(() => readReferralCode())
  const [consent, setConsent] = useState(false)
  const [consentError, setConsentError] = useState('')
  const submitKeyRef = useRef(newIdempotencyKey())
  const headingRef = useRef<HTMLHeadingElement>(null)
  const mountedRef = useRef(false)

  useEffect(() => {
    if (!mountedRef.current) {
      mountedRef.current = true
      return
    }
    headingRef.current?.focus({ preventScroll: true })
  }, [step, sent])

  const updateDraft = useCallback((patch: Partial<BriefDraft>) => {
    setDraft((current) => {
      const next = { ...current, ...patch }
      saveBriefDraft(next)
      return next
    })
  }, [])

  const handleContactChange = (field: 'name' | 'contact', value: string) => {
    updateDraft(field === 'name' ? { name: value } : { contact: value })
    if (contactErrors[field]) {
      setContactErrors((current) => ({ ...current, [field]: undefined }))
    }
  }

  const goTo = (next: number) => {
    setError('')
    setStep(Math.min(TOTAL_STEPS, Math.max(1, next)))
  }

  const validateContact = () => {
    const errors: ContactErrors = {}
    if (!draft.name.trim()) errors.name = 'Add your first name.'
    if (!draft.contact.trim()) errors.contact = 'Add an email or handle so we can send your quote.'
    setContactErrors(errors)
    return !errors.name && !errors.contact
  }

  const continueFromContact = () => {
    if (validateContact()) {
      setError('')
      setStep(2)
    }
  }

  const pickFile = (next: File | null) => {
    setFileError('')
    if (!next) {
      setFile(null)
      return
    }
    if (next.size > MAX_FILE_BYTES) {
      setFileError('File must be under 15 MB.')
      setFile(null)
      return
    }
    if (!isAcceptedFileName(next.name)) {
      setFileError('Attach a PDF, Office file, image, text file, or ZIP.')
      setFile(null)
      return
    }
    setFile(next)
  }

  const readAttribution = (): GrowthAttribution => {
    try {
      const saved = JSON.parse(window.localStorage.getItem(GROWTH_ATTRIBUTION_KEY) || 'null')
      if (saved && typeof saved.at === 'number' && Date.now() - saved.at < 30 * 86_400_000) {
        return sanitizeAttribution(saved)
      }
    } catch {}
    const fromUrl = parseAttribution(new URLSearchParams(window.location.search))
    return sanitizeAttribution(fromUrl)
  }

  const submit = async () => {
    if (submitting) return
    if (!draft.name.trim() || !draft.contact.trim()) {
      setError('Add your name and contact details before sending your brief.')
      return
    }
    if (!consent) {
      setConsentError('Accept the Terms and Privacy Policy to send your brief.')
      return
    }

    setSubmitting(true)
    setError('')

    try {
      let fileUrls = ''
      if (file) {
        const supabase = createClient()
        const safeName = file.name.replace(/[^a-zA-Z0-9._-]/g, '_')
        const path = `intake/${Date.now()}-${safeName}`
        const { error: uploadError } = await supabase.storage
          .from('uploads')
          .upload(path, file, { upsert: false })
        if (uploadError) throw new Error('Upload failed. Try again or remove the file.')
        fileUrls = supabase.storage.from('uploads').getPublicUrl(path).data.publicUrl
      }

      const lane = laneById(draft.lane)
      const deadline = deadlineById(draft.deadline)
      const volume = clampVolume(draft.volume)
      const estimate = estimateGhs({
        lane: lane.id,
        volume,
        deadline: deadline.id,
        discount: draft.discount,
      })
      const notes = draft.notes.trim()
      const name = draft.name.trim()
      const briefDetails = [
        `For ${name}.`,
        notes || `No extra notes provided. Scope: ${lane.label}, ${volume} ${lane.unit}, ${deadline.label}.`,
        `Estimate: GHS ${estimate} (${lane.label}; ${volume} ${lane.unit}; ${deadline.label}${
          draft.discount ? '; first-time discount −10%' : ''
        }). Final quote confirmed after review.`,
      ].join('\n\n')

      const attribution = readAttribution()
      const response = await fetch('/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...idempotencyHeaders(submitKeyRef.current) },
        body: JSON.stringify({
          category: lane.track,
          serviceType: lane.label,
          title: buildTicketTitle({ ...draft, volume, notes }),
          scope: `${volume} ${lane.unit}`,
          urgency: deadline.apiLabel,
          clientContact: draft.contact.trim(),
          briefDetails,
          fileUrls,
          ref: referral || readReferralCode(),
          consent,
          source: attribution.source,
          medium: attribution.medium,
          campaign: attribution.campaign,
          content: attribution.content,
          botToken: '',
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) {
        throw new Error(
          typeof data.error === 'string' ? data.error : 'Could not send your brief. Try again.'
        )
      }
      clearBriefDraft()
      submitKeyRef.current = newIdempotencyKey()
      setTicketId(typeof data.ticketId === 'string' ? data.ticketId : '')
      setSent(true)
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong. Try again.')
    } finally {
      setSubmitting(false)
    }
  }

  const startAnother = () => {
    setDraft(emptyBriefDraft())
    clearBriefDraft()
    setFile(null)
    setFileError('')
    setError('')
    setContactErrors({})
    setSubmitting(false)
    setTicketId('')
    setSent(false)
    setConsent(false)
    setConsentError('')
    submitKeyRef.current = newIdempotencyKey()
    setStep(1)
  }

  const copyTicket = async () => {
    if (!ticketId) return
    const copied = await copyText(ticketId)
    onToast(copied ? `Copied ${ticketId}` : 'Could not copy. Select the ticket ID and copy it.')
  }

  const lane = laneById(draft.lane)
  const deadline = deadlineById(draft.deadline)
  const estimate = estimateGhs({
    lane: lane.id,
    volume: draft.volume,
    deadline: deadline.id,
    discount: draft.discount,
  })
  const missingContact = !draft.name.trim() || !draft.contact.trim()
  const progress = sent ? 100 : step * 20
  const titleId = sent ? 'brief-sent-title' : 'brief-modal-title'
  const headingProps = {
    ref: headingRef,
    tabIndex: -1,
    'data-autofocus': true,
    style: { outline: 'none' },
    className: `${stepTitle} focus:outline-none`,
  }

  return (
    <ModalShell labelledBy={titleId} onClose={onClose} position="sheet" panelClassName="flex max-w-md flex-col">
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-landing-line px-5 py-4">
        <div>
          <p className="font-mono text-xs text-landing-cyan">
            {sent ? 'Ticket generated' : `Step ${step} of 5`}
          </p>
          <h2 id={titleId} className="font-display text-base font-semibold text-landing-ink">
            {sent ? 'Brief sent' : 'Start a brief'}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close brief dialog"
          className="flex size-10 shrink-0 items-center justify-center rounded-md text-landing-muted transition hover:bg-landing-line/40 hover:text-landing-ink"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>

      <div
        className="h-1 w-full shrink-0 bg-landing-bg"
        role="progressbar"
        aria-label="Brief progress"
        aria-valuemin={1}
        aria-valuemax={TOTAL_STEPS}
        aria-valuenow={sent ? TOTAL_STEPS : step}
      >
        <div
          className="h-full bg-gradient-to-r from-landing-cyan to-landing-blue transition-[width] duration-300"
          style={{ width: `${progress}%` }}
        />
      </div>

      {sent ? (
        <div className="modal-scroll min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
          <div className="rounded-xl border border-landing-green/30 bg-landing-bg p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs text-landing-muted">Ticket generated</p>
                <p className="mt-0.5 font-mono text-2xl font-bold tracking-tight text-landing-green">
                  {ticketId || 'Pending'}
                </p>
              </div>
              <span className="flex size-10 shrink-0 items-center justify-center rounded-full border border-landing-green/30 bg-landing-green/10 text-landing-green">
                <Check className="size-5" aria-hidden="true" />
              </span>
            </div>
            <h3 {...headingProps} className="sr-only">
              Brief sent
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-landing-muted">
              We&apos;ll review it and send you a price. A specialist confirms the final quote before payment,
              and Paystack / MoMo checkout is issued only after confirmation.
            </p>
            {ticketId && (
              <div className="mt-4 flex flex-wrap gap-2.5">
                <button type="button" onClick={copyTicket} className={`${SECONDARY_BUTTON} px-3`}>
                  <Copy className="size-4" aria-hidden="true" /> Copy ID
                </button>
                <Link
                  href={`/track?id=${encodeURIComponent(ticketId)}`}
                  onClick={onClose}
                  className={`${PRIMARY_BUTTON} flex-1 basis-40 whitespace-nowrap`}
                >
                  Track this ticket →
                </Link>
              </div>
            )}
          </div>

          {ticketId && (
            <Link
              href={`/chat?ticket=${encodeURIComponent(ticketId)}`}
              onClick={onClose}
              className={`${SECONDARY_BUTTON} mt-3 w-full`}
            >
              Attach to Live Chat
            </Link>
          )}
          <button
            type="button"
            onClick={startAnother}
            className="mt-3 inline-flex min-h-11 w-full items-center justify-center rounded-lg px-4 text-sm font-medium text-landing-muted transition hover:text-landing-ink"
          >
            Start another brief
          </button>
          <p className="mt-4 text-center font-mono text-xs text-landing-subtle">
            Zero exposed phone numbers · Quote before payment
          </p>
        </div>
      ) : (
        <div className="modal-scroll min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
          {referral && (
            <p className="mb-4 inline-flex items-center gap-1.5 rounded-full border border-landing-blue/40 bg-landing-blue/10 px-2.5 py-1 font-mono text-xs text-landing-ink">
              Referral · {referral}
            </p>
          )}

          {step === 1 && (
            <>
              <h3 {...headingProps}>Who should we address the quote to?</h3>
              <div className="mt-4 space-y-4">
                <div>
                  <label htmlFor="brief-name" className="text-sm font-medium text-landing-ink">
                    First name
                  </label>
                  <input
                    id="brief-name"
                    value={draft.name}
                    onChange={(event) => handleContactChange('name', event.target.value)}
                    maxLength={60}
                    autoComplete="given-name"
                    placeholder="First name"
                    aria-invalid={contactErrors.name ? true : undefined}
                    aria-describedby={contactErrors.name ? 'brief-name-error' : undefined}
                    className={`mt-2 ${FIELD}`}
                  />
                  {contactErrors.name && (
                    <p id="brief-name-error" role="alert" className="mt-1.5 text-sm text-landing-danger">
                      {contactErrors.name}
                    </p>
                  )}
                </div>
                <div>
                  <label htmlFor="brief-contact" className="text-sm font-medium text-landing-ink">
                    Email or handle
                  </label>
                  <input
                    id="brief-contact"
                    value={draft.contact}
                    onChange={(event) => handleContactChange('contact', event.target.value)}
                    maxLength={50}
                    placeholder="you@example.com or @handle"
                    aria-invalid={contactErrors.contact ? true : undefined}
                    aria-describedby={contactErrors.contact ? 'brief-contact-error' : undefined}
                    className={`mt-2 ${FIELD}`}
                  />
                  {contactErrors.contact && (
                    <p id="brief-contact-error" role="alert" className="mt-1.5 text-sm text-landing-danger">
                      {contactErrors.contact}
                    </p>
                  )}
                </div>
                <p className="text-xs leading-relaxed text-landing-subtle">
                  No phone number required. Used strictly for quote delivery. Your draft stays on this device
                  until you send it.
                </p>
              </div>
              <button type="button" onClick={continueFromContact} className={`${PRIMARY_BUTTON} mt-5 w-full`}>
                Continue to lane <ArrowRight className="size-4" aria-hidden="true" />
              </button>
            </>
          )}

          {step === 2 && (
            <>
              <h3 {...headingProps}>Which specialist lane fits best?</h3>
              <div className="mt-4 grid grid-cols-1 gap-2.5">
                {LANES.map((item) => {
                  const active = draft.lane === item.id
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => {
                        updateDraft({ lane: item.id as LaneId, volume: item.defaultVolume })
                        setError('')
                      }}
                      className={`${optionBase} ${active ? optionActive : optionIdle}`}
                    >
                      <span>{item.modalLabel}</span>
                      {active && <Check className="size-4 shrink-0 text-landing-cyan" aria-hidden="true" />}
                    </button>
                  )
                })}
              </div>
              <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row">
                <button type="button" onClick={() => goTo(1)} className={SECONDARY_BUTTON}>
                  <ArrowLeft className="size-4" aria-hidden="true" /> Back
                </button>
                <button type="button" onClick={() => goTo(3)} className={`${PRIMARY_BUTTON} flex-1`}>
                  Continue to scope <ArrowRight className="size-4" aria-hidden="true" />
                </button>
              </div>
            </>
          )}

          {step === 3 && (
            <>
              <h3 {...headingProps}>Volume &amp; deadline urgency</h3>
              <div className="mt-4 flex items-center justify-between gap-4 rounded-xl border border-landing-line bg-landing-bg px-4 py-3">
                <span className="text-sm text-landing-muted">
                  {lane.unit.charAt(0).toUpperCase() + lane.unit.slice(1)}
                </span>
                <div className="flex items-center gap-3">
                  <button
                    type="button"
                    aria-label={`Decrease ${lane.unit}`}
                    onClick={() => updateDraft({ volume: clampVolume(draft.volume - 1) })}
                    className="flex size-10 items-center justify-center rounded-lg border border-landing-line text-landing-muted transition hover:border-landing-cyan hover:text-landing-cyan"
                  >
                    −
                  </button>
                  <span
                    aria-live="polite"
                    className="min-w-8 text-center font-mono text-base font-bold tabular-nums text-landing-ink"
                  >
                    {draft.volume}
                  </span>
                  <button
                    type="button"
                    aria-label={`Increase ${lane.unit}`}
                    onClick={() => updateDraft({ volume: clampVolume(draft.volume + 1) })}
                    className="flex size-10 items-center justify-center rounded-lg border border-landing-line text-landing-muted transition hover:border-landing-cyan hover:text-landing-cyan"
                  >
                    +
                  </button>
                </div>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-2" role="group" aria-label="Deadline urgency">
                {DEADLINES.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={draft.deadline === item.id}
                    onClick={() => updateDraft({ deadline: item.id })}
                    className={`${optionBase} ${draft.deadline === item.id ? optionActive : optionIdle}`}
                  >
                    <span>{item.label}</span>
                    <span
                      className={`font-mono text-xs ${
                        item.id === 'urgent'
                          ? 'text-landing-cyan'
                          : item.id === 'standard'
                            ? 'text-landing-subtle'
                            : 'text-landing-muted'
                      }`}
                    >
                      {item.shortLabel}
                    </span>
                  </button>
                ))}
              </div>

              <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row">
                <button type="button" onClick={() => goTo(2)} className={SECONDARY_BUTTON}>
                  <ArrowLeft className="size-4" aria-hidden="true" /> Back
                </button>
                <button type="button" onClick={() => goTo(4)} className={`${PRIMARY_BUTTON} flex-1`}>
                  Continue to notes <ArrowRight className="size-4" aria-hidden="true" />
                </button>
              </div>
            </>
          )}

          {step === 4 && (
            <>
              <h3 {...headingProps}>Notes &amp; optional file</h3>
              <label htmlFor="brief-notes" className="mt-4 block text-sm font-medium text-landing-ink">
                What should the specialist know?
              </label>
              <textarea
                id="brief-notes"
                rows={4}
                value={draft.notes}
                onChange={(event) => updateDraft({ notes: event.target.value })}
                maxLength={1200}
                placeholder="Course rubric, target slides, or error log summary..."
                className={`mt-2 min-h-32 resize-y py-3 ${FIELD}`}
              />
              <div className="mt-2 flex items-center justify-between gap-2 text-xs text-landing-subtle">
                <span>Specific instructions help us quote accurately.</span>
                <span className="font-mono tabular-nums">{draft.notes.length}/1200</span>
              </div>

              <div className="mt-4">
                <label
                  htmlFor="brief-file"
                  data-active={dragging}
                  onDragEnter={(event) => {
                    event.preventDefault()
                    setDragging(true)
                  }}
                  onDragOver={(event) => {
                    event.preventDefault()
                    setDragging(true)
                  }}
                  onDragLeave={(event) => {
                    event.preventDefault()
                    setDragging(false)
                  }}
                  onDrop={(event) => {
                    event.preventDefault()
                    setDragging(false)
                    pickFile(event.dataTransfer.files?.[0] ?? null)
                  }}
                  className="landing-dropzone flex cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-landing-line bg-landing-bg/60 px-4 py-5 text-center transition hover:border-landing-cyan/60"
                >
                  {file ? (
                    <FileText className="size-5 text-landing-cyan" aria-hidden="true" />
                  ) : (
                    <Paperclip className="size-5 text-landing-cyan" aria-hidden="true" />
                  )}
                  <span className="max-w-full break-words text-sm text-landing-ink">
                    {file ? file.name : 'Drag & drop or tap to add an attachment'}
                  </span>
                  <span className="font-mono text-xs text-landing-subtle">
                    {file ? formatFileSize(file.size) : 'PDF, Office, image, text or ZIP · 15 MB max'}
                  </span>
                  <span className="font-mono text-xs text-landing-subtle">
                    Auto-purged 7 days after delivery
                  </span>
                  <input
                    id="brief-file"
                    type="file"
                    accept={ACCEPTED_FILE_TYPES}
                    className="sr-only"
                    onChange={(event) => {
                      pickFile(event.target.files?.[0] ?? null)
                      event.target.value = ''
                    }}
                  />
                </label>
                {fileError && (
                  <p role="alert" className="mt-2 text-sm text-landing-danger">
                    {fileError}
                  </p>
                )}
                {file && (
                  <button
                    type="button"
                    onClick={() => setFile(null)}
                    className="mt-2 inline-flex min-h-10 items-center gap-1.5 text-sm text-landing-muted transition hover:text-landing-ink"
                  >
                    <X className="size-4" aria-hidden="true" /> Remove file
                  </button>
                )}
              </div>

              <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row">
                <button type="button" onClick={() => goTo(3)} className={SECONDARY_BUTTON}>
                  <ArrowLeft className="size-4" aria-hidden="true" /> Back
                </button>
                <button type="button" onClick={() => goTo(5)} className={`${PRIMARY_BUTTON} flex-1`}>
                  Review brief <ArrowRight className="size-4" aria-hidden="true" />
                </button>
              </div>
            </>
          )}

          {step === 5 && (
            <>
              <h3 {...headingProps}>Review your brief</h3>
              <div className="mt-4 rounded-xl border border-landing-line bg-landing-bg p-4">
                <p className="font-mono text-xs uppercase tracking-[0.2em] text-landing-cyan">Brief Review</p>
                <dl className="mt-3 space-y-2.5 text-sm">
                  <ReviewRow label="Name" value={draft.name.trim() || 'Not added yet'} />
                  <ReviewRow label="Contact" value={draft.contact.trim() || 'Not added yet'} />
                  <ReviewRow label="Lane" value={lane.label} />
                  <ReviewRow label="Scope" value={`${draft.volume} ${lane.unit}`} />
                  <ReviewRow label="Deadline" value={deadline.label} />
                  <ReviewRow label="Estimate" value={`GHS ${estimate}`} emphasis />
                  {referral && <ReviewRow label="Referral" value={referral} />}
                  {file && <ReviewRow label="Attachment" value={file.name} />}
                </dl>
                {draft.notes.trim() && (
                  <div className="mt-3 border-t border-landing-line pt-3">
                    <p className="text-xs text-landing-subtle">Notes</p>
                    <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-landing-muted">
                      {draft.notes.trim()}
                    </p>
                  </div>
                )}
              </div>

              {missingContact && (
                <div className="mt-3 rounded-xl border border-landing-danger/30 bg-landing-danger/10 p-3.5">
                  <p className="text-sm text-landing-danger">
                    Add your name and contact so we can send your quote.
                  </p>
                  <button
                    type="button"
                    onClick={() => goTo(1)}
                    className="mt-2 inline-flex min-h-10 items-center text-sm font-medium text-landing-ink underline decoration-landing-danger/60 underline-offset-4 transition hover:text-landing-cyan"
                  >
                    Add contact details
                  </button>
                </div>
              )}

              {error && (
                <p
                  role="alert"
                  className="mt-3 rounded-lg border border-landing-danger/30 bg-landing-danger/10 px-3 py-2 text-sm text-landing-danger"
                >
                  {error}
                </p>
              )}

              <label
                htmlFor="brief-consent"
                className="mt-4 flex cursor-pointer items-start gap-3 rounded-xl border border-landing-line bg-landing-bg/60 p-3.5 text-sm leading-relaxed text-landing-muted"
              >
                <input
                  id="brief-consent"
                  type="checkbox"
                  checked={consent}
                  onChange={(event) => {
                    setConsent(event.target.checked)
                    if (event.target.checked) setConsentError('')
                  }}
                  aria-invalid={consentError ? true : undefined}
                  aria-describedby={consentError ? 'brief-consent-error' : undefined}
                  className="mt-1 size-4 shrink-0"
                />
                <span>
                  I accept the{' '}
                  <Link
                    href="/terms"
                    target="_blank"
                    className="text-landing-ink underline decoration-landing-cyan/60 underline-offset-4 hover:text-landing-cyan"
                  >
                    Terms
                  </Link>{' '}
                  and{' '}
                  <Link
                    href="/privacy"
                    target="_blank"
                    className="text-landing-ink underline decoration-landing-cyan/60 underline-offset-4 hover:text-landing-cyan"
                  >
                    Privacy Policy
                  </Link>
                  , and consent to Gemini Nexus storing this brief and my contact details so the team can
                  quote and deliver it.
                </span>
              </label>
              {consentError && (
                <p
                  id="brief-consent-error"
                  role="alert"
                  className="mt-3 rounded-lg border border-landing-danger/30 bg-landing-danger/10 px-3 py-2 text-sm text-landing-danger"
                >
                  {consentError}
                </p>
              )}

              <p className="mt-3 text-xs leading-relaxed text-landing-subtle">
                Final price is confirmed by a specialist before any payment. Paystack checkout link is issued
                only after quote confirmation.
              </p>

              <div className="mt-5 flex flex-col-reverse gap-2.5 sm:flex-row">
                <button
                  type="button"
                  onClick={() => goTo(4)}
                  disabled={submitting}
                  className={SECONDARY_BUTTON}
                >
                  <ArrowLeft className="size-4" aria-hidden="true" /> Back
                </button>
                <button
                  type="button"
                  onClick={submit}
                  disabled={submitting || missingContact}
                  className={`${PRIMARY_BUTTON} flex-1 whitespace-nowrap`}
                >
                  {submitting ? (
                    <Loader2 className="size-4 animate-spin" aria-hidden="true" />
                  ) : (
                    <Send className="size-4" aria-hidden="true" />
                  )}
                  {submitting ? 'Sending…' : 'Send brief'}
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </ModalShell>
  )
}
