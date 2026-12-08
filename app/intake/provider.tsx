'use client'

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createClient } from '@/lib/supabase/client'
import { uploadStorageFile } from '@/lib/client-upload'
import { readClientProfile, saveClientProfile } from '@/lib/client-profile'
import { defaultQuote, quoteFor, type QuoteSelection, type ScopeTrack } from '@/components/intake/pricing'
import { quoteForPreset, type QuickScopePreset } from '@/components/intake/quick-scope'
import { usePricingConfig } from '@/components/intake/use-pricing-config'
import { GROWTH_ATTRIBUTION_KEY, hasAttribution, parseAttribution, sanitizeAttribution, type GrowthAttribution } from '@/lib/growth-core'
import { idempotencyHeaders, newIdempotencyKey } from '@/lib/idempotency-key'
import { MAX_UPLOAD_BYTES } from '@/lib/file-sniff'
import { prepareImageFile } from '@/lib/image-prep'
import { friendlyErrorText } from '@/lib/api-error'

export type Track = ScopeTrack

type Draft = {
  track: Track
  quote: QuoteSelection
  title: string
  brief: string
  contact: string
  urgency: string
  clientName: string
  phone: string
  university: string
  department: string
  deliverables: string[]
  ticketId: string
  sent: boolean
  consent: boolean
  botToken?: string
}

type IntakeContextValue = Draft & {
  hydrated: boolean
  file: File | null
  files: File[]
  returningClient: boolean
  error: string
  submitting: boolean
  setTrack: (value: Track) => void
  setTitle: (value: string) => void
  setBrief: (value: string) => void
  setContact: (value: string) => void
  setConsent: (value: boolean) => void
  setBotToken: (value: string) => void
  setUrgency: (value: string) => void
  setClientName: (value: string) => void
  setPhone: (value: string) => void
  setUniversity: (value: string) => void
  setDepartment: (value: string) => void
  setDeliverables: (value: string[]) => void
  setError: (value: string) => void
  updateQuote: (selection: QuoteSelection) => void
  applyQuickScope: (preset: QuickScopePreset) => void
  selectFile: (file: File | null) => void
  selectFiles: (files: File[]) => Promise<void>
  removeFile: (index: number) => void
  dispatch: () => Promise<void>
  reset: () => void
}

const STORAGE_KEY = 'inquire_intake_draft'
const MAX_FILE_BYTES = MAX_UPLOAD_BYTES
const REF_KEY = 'inquire_ref'
const SOURCE_KEY = 'inquire_source'
const REF_DAYS = 30
const DRAFT_TTL_MS = 7 * 24 * 60 * 60 * 1000

const defaults: Draft = {
  track: 'academic',
  quote: defaultQuote,
  title: '',
  brief: '',
  contact: '',
  urgency: 'Standard',
  clientName: '',
  phone: '',
  university: '',
  department: '',
  deliverables: [],
  ticketId: '',
  sent: false,
  consent: false,
}

const IntakeContext = createContext<IntakeContextValue | null>(null)

function readReferral(): string {
  try {
    const cookie = document.cookie.split('; ').find((item) => item.startsWith(`${REF_KEY}=`))?.split('=').slice(1).join('=')
    if (cookie) return decodeURIComponent(cookie)
    const saved = JSON.parse(localStorage.getItem(REF_KEY) || 'null')
    if (saved?.code && Date.now() - saved.at < REF_DAYS * 86_400_000) return saved.code
  } catch {}
  return ''
}

function readSource(): GrowthAttribution {
  const empty: GrowthAttribution = { source: '', medium: '', campaign: '', content: '' }
  // Intake-local attribution first, then the global Stage G attribution the
  // tracker captured on any public page (home, workflow, frequently asked
  // questions, and so on) before the visitor reached intake.
  for (const key of [SOURCE_KEY, GROWTH_ATTRIBUTION_KEY]) {
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null')
      if (saved && typeof saved.at === 'number' && Date.now() - saved.at < REF_DAYS * 86_400_000) {
        return sanitizeAttribution(saved)
      }
    } catch {}
  }
  return empty
}

function rememberSource() {
  const attribution = parseAttribution(new URLSearchParams(window.location.search))
  if (!hasAttribution(attribution)) return
  try {
    localStorage.setItem(SOURCE_KEY, JSON.stringify({ ...attribution, at: Date.now() }))
  } catch {}
}

function rememberReferral() {
  const ref = new URLSearchParams(window.location.search).get('ref')
  if (!ref || !/^[A-Za-z0-9]{4,20}$/.test(ref)) return
  const code = ref.toUpperCase()
  localStorage.setItem(REF_KEY, JSON.stringify({ code, at: Date.now() }))
  document.cookie = `${REF_KEY}=${encodeURIComponent(code)}; Max-Age=${REF_DAYS * 86_400}; Path=/; SameSite=Lax${window.location.protocol === 'https:' ? '; Secure' : ''}`
}

export function IntakeProvider({ children }: { children: ReactNode }) {
  const pricingConfig = usePricingConfig()
  const pricingReady = useRef(false)
  const [hydrated, setHydrated] = useState(false)
  const [draft, setDraft] = useState<Draft>(defaults)
  const [files, setFiles] = useState<File[]>([])
  const [returningClient, setReturningClient] = useState(false)
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const submitKeyRef = useRef(newIdempotencyKey())
  const file = files[0] ?? null

  useEffect(() => {
    rememberReferral()
    rememberSource()
    try {
      // Group 3: drafts persist in localStorage (survives webview eviction
      // and browser restarts) for 7 days, without contact details — the
      // returning-client profile fills name/phone/contact back in below.
      const raw = localStorage.getItem(STORAGE_KEY) || sessionStorage.getItem(STORAGE_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as { draft?: Partial<Draft>; savedAt?: number }
        const saved = (parsed.draft || parsed) as Partial<Draft>
        const fresh = typeof parsed.savedAt !== 'number' || Date.now() - parsed.savedAt < DRAFT_TTL_MS
        if (fresh) {
          setDraft({ ...defaults, ...saved, contact: '', phone: '', clientName: '', quote: quoteFor({ ...defaultQuote, ...saved.quote, pricingConfig }) })
        }
      }
      sessionStorage.removeItem(STORAGE_KEY)
    } catch {}
    // Repeat clients keep their details in this browser only.
    const profile = readClientProfile()
    if (profile) {
      setReturningClient(true)
      setDraft((current) => ({
        ...current,
        clientName: current.clientName || profile.name,
        phone: current.phone || profile.phone,
        university: current.university || profile.university,
        department: current.department || profile.department,
        contact: current.contact || profile.phone,
      }))
    }
    // Deep links from service cards / agent promo presets preselect the brief.
    const params = new URLSearchParams(window.location.search)
    const requested = params.get('track')
    if (requested === 'academic' || requested === 'media' || requested === 'systems') {
      setDraft((current) => ({ ...current, track: requested }))
    }
    const categoryPresets: Record<string, Partial<QuoteSelection>> = {
      code: { category: 'Code Debugging and Architecture Review', track: 'systems' },
      slides: { category: 'Slide Deck Design', track: 'media' },
      research: { category: 'Study Guide Preparation', track: 'academic' },
      system: { category: 'Data Analysis Walkthrough', track: 'systems' },
      general: { category: 'Proofreading and Formatting', track: 'academic' },
    }
    const preset = categoryPresets[params.get('cat') || '']
    if (preset) {
      setDraft((current) => {
        const quote = quoteFor({ ...current.quote, ...preset, pricingConfig })
        return { ...current, track: quote.track, quote, urgency: quote.urgency }
      })
    }
    setHydrated(true)
  }, [])

  // Once editable pricing loads, reprice the current selection with it.
  useEffect(() => {
    if (!pricingConfig || pricingReady.current) return
    pricingReady.current = true
    setDraft((current) => ({ ...current, quote: quoteFor({ ...current.quote, pricingConfig }) }))
  }, [pricingConfig])

  useEffect(() => {
    if (!hydrated) return
    try {
      const { contact: _c, phone: _p, clientName: _n, botToken: _b, ...safeDraft } = draft
      localStorage.setItem(STORAGE_KEY, JSON.stringify({ draft: { ...safeDraft, contact: '', phone: '', clientName: '', botToken: '' }, savedAt: Date.now() }))
    } catch {}
  }, [draft, hydrated])

  // Warn before leaving with unsaved brief changes (tab close, reload, or
  // an in-app link away from intake).
  const leavingDirty = hydrated && !draft.sent && (!!draft.title.trim() || !!draft.brief.trim() || !!draft.contact.trim() || files.length > 0)
  useEffect(() => {
    if (!leavingDirty) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = '' }
    const onClick = (event: MouseEvent) => {
      const anchor = event.target instanceof Element ? event.target.closest('a') : null
      const href = anchor?.getAttribute('href') || ''
      if (href.startsWith('/') && !href.startsWith('/intake')) {
        if (!window.confirm('You have unsaved changes in your brief. Leave this page without sending it?')) {
          event.preventDefault()
          event.stopPropagation()
        }
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    document.addEventListener('click', onClick, true)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      document.removeEventListener('click', onClick, true)
    }
  }, [leavingDirty])

  const update = useCallback(<K extends keyof Draft>(key: K, value: Draft[K]) => {
    setDraft((current) => ({ ...current, [key]: value }))
  }, [])

  const updateQuote = useCallback((quote: QuoteSelection) => {
    setDraft((current) => ({ ...current, quote, track: quote.track, urgency: quote.urgency }))
  }, [])

  // Quick scopes only prefill — every field remains editable in the estimator and steps below.
  const applyQuickScope = useCallback((preset: QuickScopePreset) => {
    const quote = quoteForPreset(preset, pricingConfig)
    setDraft((current) => ({ ...current, quote, track: quote.track, urgency: quote.urgency }))
  }, [])

  const selectFiles = useCallback(async (next: File[]) => {
    setError('')
    if (!next.length) {
      setFiles([])
      return
    }
    // Group 3: photos are converted/downscaled and EXIF-stripped here, at
    // selection time, so the manifest shows exactly what will be sent.
    const accepted: File[] = []
    for (const item of next) {
      try {
        const prepared = await prepareImageFile(item)
        accepted.push(prepared instanceof File ? prepared : new File([prepared], item.name, { type: prepared.type || item.type, lastModified: item.lastModified }))
      } catch (caught) {
        setError(caught instanceof Error ? caught.message : 'We could not read one of those files.')
      }
    }
    if (!accepted.length) return
    setFiles((current) => {
      const seen = new Set(current.map((item) => `${item.name}:${item.size}:${item.lastModified}`))
      return [...current, ...accepted.filter((item) => {
        const key = `${item.name}:${item.size}:${item.lastModified}`
        if (seen.has(key)) return false
        seen.add(key)
        return true
      })]
    })
  }, [])

  const selectFile = useCallback((next: File | null) => selectFiles(next ? [next] : []), [selectFiles])

  const removeFile = useCallback((index: number) => {
    setFiles((current) => current.filter((_, position) => position !== index))
  }, [])

  const dispatch = useCallback(async () => {
    if (submitting) return
    const { title, brief, contact, quote, track, deliverables, clientName, phone, university, department, consent } = draft
    if (!title.trim() || !brief.trim()) {
      setError('A title and brief description are required to dispatch your request.')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const fileUrls: string[] = []
      if (files.length) {
        const supabase = createClient()
        for (const item of files) {
          try {
            fileUrls.push(await uploadStorageFile(supabase, item))
          } catch {
            throw new Error('A file could not be uploaded. Try again, or remove it and send it through Live Chat.')
          }
        }
      }
      const details = [
        brief.trim(),
        deliverables.length ? `Deliverables: ${deliverables.join(', ')}` : '',
        [
          clientName && `Client: ${clientName}`,
          phone && `Phone (optional): ${phone}`,
          university && `University: ${university}`,
          department && `Department: ${department}`,
        ].filter(Boolean).join('; '),
      ].filter(Boolean).join('\n\n')
      const attribution = readSource()
      const response = await fetch('/api/submissions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...idempotencyHeaders(submitKeyRef.current) },
        body: JSON.stringify({
          category: track,
          serviceType: quote.category,
          title,
          scope: `${quote.volume} ${quote.unit}`,
          urgency: quote.urgency,
          clientContact: contact,
          briefDetails: `${details}\n\nConsultation estimate: GHS ${quote.low}–${quote.high}; ${quote.academicLevel}; ${quote.citationAudit ? 'citation audit included' : 'no citation audit'}. Final quote confirmed after review.`,
          fileUrls: fileUrls.join(','),
          ref: readReferral(),
          consent,
          source: attribution.source,
          campaign: attribution.campaign,
          medium: attribution.medium,
          content: attribution.content,
          botToken: draft.botToken || '',
        }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(friendlyErrorText(data, 'We could not send your brief. Please try again.'))
      saveClientProfile({ name: clientName.trim(), phone: phone.trim(), university: university.trim(), department: department.trim() })
      setReturningClient(true)
      submitKeyRef.current = newIdempotencyKey()
      setDraft((current) => ({ ...current, ticketId: data.ticketId || '', sent: true }))
    } catch (caught) {
      setError(caught instanceof Error ? caught.message : 'Something went wrong. Please try again.')
    } finally {
      setSubmitting(false)
    }
  }, [draft, files, submitting])

  const reset = useCallback(() => {
    const profile = readClientProfile()
    setDraft({
      ...defaults,
      clientName: profile?.name ?? '',
      phone: profile?.phone ?? '',
      university: profile?.university ?? '',
      department: profile?.department ?? '',
      contact: profile?.phone ?? '',
    })
    setFiles([])
    setError('')
    submitKeyRef.current = newIdempotencyKey()
    try { localStorage.removeItem(STORAGE_KEY); sessionStorage.removeItem(STORAGE_KEY) } catch {}
  }, [])

  const value = useMemo<IntakeContextValue>(() => ({
    ...draft,
    hydrated,
    file,
    files,
    returningClient,
    error,
    submitting,
    setTrack: (value) => update('track', value),
    setTitle: (value) => update('title', value),
    setBrief: (value) => update('brief', value),
    setContact: (value) => update('contact', value),
    setConsent: (value) => update('consent', value),
    setBotToken: (value) => update('botToken', value),
    setUrgency: (value) => update('urgency', value),
    setClientName: (value) => update('clientName', value),
    setPhone: (value) => update('phone', value),
    setUniversity: (value) => update('university', value),
    setDepartment: (value) => update('department', value),
    setDeliverables: (value) => update('deliverables', value),
    setError,
    updateQuote,
    applyQuickScope,
    selectFile,
    selectFiles,
    removeFile,
    dispatch,
    reset,
  }), [draft, hydrated, file, files, returningClient, error, submitting, update, updateQuote, applyQuickScope, selectFile, selectFiles, removeFile, dispatch, reset])

  return <IntakeContext.Provider value={value}>{children}</IntakeContext.Provider>
}

export function useIntake() {
  const context = useContext(IntakeContext)
  if (!context) throw new Error('useIntake must be used inside IntakeProvider')
  return context
}
