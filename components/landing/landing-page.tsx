'use client'

import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { SiteHeader } from './site-header'
import { Hero } from './hero'
import { WorkflowSection } from './workflow-section'
import { ServicesSection } from './services-section'
import { EstimatorSection } from './estimator-section'
import { TrustSection } from './trust-section'
import { LandingFooter } from './landing-footer'
import { Preloader } from './preloader'
import { BriefModal } from './brief-modal'
import { ProofModal } from './proof-modal'
import { CommandPalette, type PaletteCommand } from './command-palette'
import { LiveChatLauncher } from './live-chat-launcher'
import {
  clampVolume,
  deadlineById,
  estimateGhs,
  laneById,
  type DeadlineId,
  type LaneId,
  type ProofTab,
} from './data'
import {
  applyBriefSeed,
  captureReferralFromLocation,
  loadBriefDraft,
  saveBriefDraft,
  type BriefSeed,
} from './brief-draft'
import { copyText } from './clipboard'

type BriefOpen = { id: number; step: number; seed?: BriefSeed }
type ProofOpen = { id: number; tab: ProofTab }

type EstimatorState = {
  service: LaneId
  volume: number
  deadline: DeadlineId
  discount: boolean
  presetNote: string
}

export function LandingPage() {
  const router = useRouter()
  const overlayId = useRef(0)
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null)

  const [briefOpen, setBriefOpen] = useState<BriefOpen | null>(null)
  const [proofOpen, setProofOpen] = useState<ProofOpen | null>(null)
  const [paletteOpen, setPaletteOpen] = useState(false)
  const [toast, setToast] = useState('')
  const [loaderKey] = useState(0)
  const [estimator, setEstimator] = useState<EstimatorState>({
    service: 'research',
    volume: laneById('research').defaultVolume,
    deadline: 'standard',
    discount: false,
    presetNote: '',
  })

  const showToast = useCallback((message: string) => {
    setToast(message)
    if (toastTimer.current) clearTimeout(toastTimer.current)
    toastTimer.current = setTimeout(() => setToast(''), 2400)
  }, [])

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current)
    }
  }, [])

  useEffect(() => {
    captureReferralFromLocation()
  }, [])



  useEffect(() => {
    const items = Array.from(document.querySelectorAll<HTMLElement>('.landing-reveal'))
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (reduce || !('IntersectionObserver' in window)) {
      items.forEach((item) => item.classList.add('is-visible'))
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (!entry.isIntersecting) return
          const el = entry.target as HTMLElement
          const siblings = Array.from(el.parentElement?.querySelectorAll<HTMLElement>('.landing-reveal') ?? [])
          const idx = Math.max(0, siblings.indexOf(el))
          el.style.setProperty('--reveal-delay', `${Math.min(idx * 90, 360)}ms`)
          el.classList.add('is-visible')
          observer.unobserve(el)
        })
      },
      { threshold: 0.12, rootMargin: '0px 0px -40px 0px' }
    )
    items.forEach((item) => observer.observe(item))
    return () => observer.disconnect()
  }, [])

  const openBrief = useCallback((step = 1, seed?: BriefSeed) => {
    setPaletteOpen(false)
    setProofOpen(null)
    overlayId.current += 1
    setBriefOpen({ id: overlayId.current, step, seed })
    const url = new URL(window.location.href)
    url.searchParams.set('modal', 'brief')
    url.searchParams.set('step', String(step))
    window.history.pushState({ modal: 'brief', step }, '', url.pathname + '?' + url.searchParams.toString() + url.hash)
  }, [])

  const closeBrief = useCallback(() => {
    setBriefOpen(null)
    const url = new URL(window.location.href)
    if (url.searchParams.get('modal') === 'brief') { url.searchParams.delete('modal'); url.searchParams.delete('step'); window.history.pushState({}, '', url.pathname + (url.search ? url.search : '') + url.hash) }
  }, [])

  const openProof = useCallback((tab: ProofTab = 'research') => {
    setPaletteOpen(false)
    setBriefOpen(null)
    overlayId.current += 1
    setProofOpen({ id: overlayId.current, tab })
    const url = new URL(window.location.href)
    url.searchParams.set('modal', 'proof')
    url.searchParams.set('tab', tab)
    window.history.pushState({ modal: 'proof', tab }, '', url.pathname + '?' + url.searchParams.toString() + url.hash)
  }, [])

  const closeProof = useCallback(() => {
    setProofOpen(null)
    const url = new URL(window.location.href)
    if (url.searchParams.get('modal') === 'proof') { url.searchParams.delete('modal'); url.searchParams.delete('tab'); window.history.pushState({}, '', url.pathname + (url.search ? url.search : '') + url.hash) }
  }, [])

  const openPalette = useCallback(() => {
    setBriefOpen(null)
    setProofOpen(null)
    setPaletteOpen(true)
    const url = new URL(window.location.href)
    url.searchParams.set('modal', 'palette')
    window.history.pushState({ modal: 'palette' }, '', url.pathname + '?' + url.searchParams.toString() + url.hash)
  }, [])

  const closePalette = useCallback(() => {
    setPaletteOpen(false)
    const url = new URL(window.location.href)
    if (url.searchParams.get('modal') === 'palette') { url.searchParams.delete('modal'); window.history.pushState({}, '', url.pathname + (url.search ? url.search : '') + url.hash) }
  }, [])

  const scrollToId = useCallback((id: string) => {
    const target = document.getElementById(id)
    if (!target) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  }, [])

  const scrollToEstimator = useCallback(() => scrollToId('estimator'), [scrollToId])

  const startFresh = useCallback(() => openBrief(1), [openBrief])
  const openLaneStep = useCallback(() => openBrief(2), [openBrief])
  const openProofSamples = useCallback(() => openProof('research'), [openProof])

  // URL query <-> modal sync (Back closes modals). Real pages remain canonical.
  useEffect(() => {
    const apply = () => {
      const p = new URLSearchParams(window.location.search)
      const m = p.get('modal')
      if (m === 'brief') {
        const step = Math.max(1, Math.min(5, Number(p.get('step') || 1)))
        overlayId.current += 1
        setBriefOpen({ id: overlayId.current, step })
        setProofOpen(null)
        setPaletteOpen(false)
      } else if (m === 'proof') {
        const tab = (p.get('tab') as ProofTab) || 'research'
        overlayId.current += 1
        setProofOpen({ id: overlayId.current, tab: (tab === 'slides' || tab === 'technical') ? tab : 'research' })
        setBriefOpen(null)
        setPaletteOpen(false)
      } else if (m === 'palette') {
        setBriefOpen(null); setProofOpen(null); setPaletteOpen(true)
      } else {
        setBriefOpen(null); setProofOpen(null); setPaletteOpen(false)
      }
    }
    apply()
    window.addEventListener('popstate', apply)
    return () => window.removeEventListener('popstate', apply)
  }, [])

  const handleLaneSelect = (lane: LaneId) => {
    const seed: BriefSeed = { lane, volume: laneById(lane).defaultVolume }
    saveBriefDraft(applyBriefSeed(loadBriefDraft(), seed))
    openBrief(2, seed)
  }

  const handlePreset = (lane: LaneId, volume: number, note: string, label: string) => {
    setEstimator((current) => ({ ...current, service: lane, volume, presetNote: note }))
    saveBriefDraft(applyBriefSeed(loadBriefDraft(), { lane, volume, notes: note }))
    scrollToEstimator()
    showToast(`Loaded ${label} preset`)
  }

  const handleServiceChange = (lane: LaneId) => {
    setEstimator((current) => ({
      ...current,
      service: lane,
      volume: laneById(lane).defaultVolume,
      presetNote: '',
    }))
  }

  const handleVolumeChange = (volume: number) => {
    setEstimator((current) => ({ ...current, volume: clampVolume(volume) }))
  }

  const handleDeadlineChange = (deadline: DeadlineId) => {
    setEstimator((current) => ({ ...current, deadline }))
  }

  const handleDiscountChange = (discount: boolean) => {
    setEstimator((current) => ({ ...current, discount }))
  }

  const handleCopyQuote = async () => {
    const lane = laneById(estimator.service)
    const deadline = deadlineById(estimator.deadline)
    const total = estimateGhs({
      lane: estimator.service,
      volume: estimator.volume,
      deadline: estimator.deadline,
      discount: estimator.discount,
    })
    const text = `Gemini Nexus Estimate: ${lane.label} (${estimator.volume} ${lane.unit}) · ${deadline.label}${
      estimator.discount ? ' · First-Time Discount (−10%)' : ''
    } = GHS ${total}`
    const copied = await copyText(text)
    showToast(copied ? 'GHS quote copied' : 'Could not copy the quote. Select the estimate and copy it.')
  }

  const handleLockIn = () => {
    const seed: BriefSeed = {
      lane: estimator.service,
      volume: estimator.volume,
      deadline: estimator.deadline,
      discount: estimator.discount,
      ...(estimator.presetNote ? { notes: estimator.presetNote } : {}),
    }
    const nextDraft = applyBriefSeed(loadBriefDraft(), seed)
    saveBriefDraft(nextDraft)
    const readyForReview = Boolean(nextDraft.name.trim() && nextDraft.contact.trim())
    openBrief(readyForReview ? 4 : 1, seed)
  }

  const commands = useMemo<PaletteCommand[]>(
    () => [
      {
        id: 'brief',
        label: 'Start a brief',
        hint: '5-step intake',
        keywords: 'new brief submit request',
        run: () => openBrief(1),
      },
      {
        id: 'track',
        label: 'Track a ticket',
        hint: '/track',
        keywords: 'status ticket lookup',
        run: () => router.push('/track'),
      },
      {
        id: 'proof',
        label: 'Before / After proof',
        hint: 'APA, slides, diff',
        keywords: 'samples anonymized',
        run: () => openProof('research'),
      },
      {
        id: 'faq',
        label: 'FAQ',
        hint: '/faq',
        keywords: 'privacy momo revisions referrals',
        run: () => router.push('/faq'),
      },
      {
        id: 'staff',
        label: 'Staff Sign-In',
        hint: '/auth/signin',
        keywords: 'admin agent login workspace',
        run: () => router.push('/auth/signin'),
      },
      {
        id: 'chat',
        label: 'Live Chat',
        hint: '/chat',
        keywords: 'desk message support',
        run: () => router.push('/chat'),
      },
      {
        id: 'estimator',
        label: 'GHS estimator',
        hint: 'Rates & deadlines',
        keywords: 'price quote cost',
        run: scrollToEstimator,
      },
    ],
    [openBrief, openProof, router, scrollToEstimator]
  )

  return (
    <div
      id="top"
      className="landing-root relative min-h-screen overflow-x-clip bg-landing-bg font-sans text-landing-ink antialiased"
    >
      <Preloader replayKey={loaderKey} />
      <SiteHeader onStartBrief={startFresh} onOpenPalette={openPalette} />

      <main className="landing-main">
        <Hero onStartBrief={startFresh} />
        <WorkflowSection
          onStartBrief={startFresh}
          onLaneStep={openLaneStep}
          onQuoteStep={scrollToEstimator}
          onOpenProof={openProofSamples}
        />
        <ServicesSection onLaneSelect={handleLaneSelect} onProof={openProof} onPreset={handlePreset} />
        <EstimatorSection
          service={estimator.service}
          volume={estimator.volume}
          deadline={estimator.deadline}
          discount={estimator.discount}
          onServiceChange={handleServiceChange}
          onVolumeChange={handleVolumeChange}
          onDeadlineChange={handleDeadlineChange}
          onDiscountChange={handleDiscountChange}
          onLockIn={handleLockIn}
          onCopy={handleCopyQuote}
        />
        <TrustSection onOpenProof={openProofSamples} />
      </main>

      <LandingFooter
        onStartBrief={startFresh}
        onOpenProof={openProofSamples}
        onOpenPalette={openPalette}
      />

      <LiveChatLauncher />

      <div
        role="status"
        aria-live="polite"
        style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
        className={`pointer-events-none fixed bottom-24 left-1/2 z-[90] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-full border border-landing-cyan/30 bg-landing-surface/95 px-4 py-2 font-mono text-xs text-landing-cyan shadow-2xl shadow-black/40 backdrop-blur-md transition duration-200 sm:bottom-6 ${
          toast ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'
        }`}
      >
        {toast}
      </div>

      {briefOpen && (
        <BriefModal
          key={briefOpen.id}
          initialStep={briefOpen.step}
          seed={briefOpen.seed}
          onClose={closeBrief}
          onToast={showToast}
        />
      )}
      {proofOpen && (
        <ProofModal key={proofOpen.id} initialTab={proofOpen.tab} onClose={closeProof} />
      )}
      {paletteOpen && <CommandPalette commands={commands} onClose={closePalette} />}
    </div>
  )
}
