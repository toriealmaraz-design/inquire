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
import { copyText } from './clipboard'

import { ProofSamples } from '@/components/intake/proof-samples'
import { SessionLanding } from '@/components/session-landing'

import { clampVolume, deadlineById, estimateGhs, laneById } from './data'
import {
  applyBriefSeed,
  captureReferralFromLocation,
  loadBriefDraft,
  saveBriefDraft,
  type BriefSeed,
} from './brief-draft'

type BriefOpen = { id: number; step: number; seed?: BriefSeed }
type ProofOpen = { id: number; tab: string }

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
  const [loaderKey, setLoaderKey] = useState(0)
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
          entry.target.classList.add('is-visible')
          observer.unobserve(entry.target)
        })
      },
      { threshold: 0.1, rootMargin: '0px 0px -40px 0px' }
    )
    items.forEach((item) => observer.observe(item))
    return () => observer.disconnect()
  }, [])

  const openBrief = useCallback((step = 1, seed?: BriefSeed) => {
    setPaletteOpen(false)
    setProofOpen(null)
    overlayId.current += 1
    setBriefOpen({ id: overlayId.current, step, seed })
  }, [])

  const closeBrief = useCallback(() => setBriefOpen(null), [])

  const openProof = useCallback((tab: ProofOpen['tab'] = 'research') => {
    setPaletteOpen(false)
    setBriefOpen(null)
    overlayId.current += 1
    setProofOpen({ id: overlayId.current, tab })
  }, [])

  const closeProof = useCallback(() => setProofOpen(null), [])

  const openPalette = useCallback(() => {
    setBriefOpen(null)
    setProofOpen(null)
    setPaletteOpen(true)
  }, [])

  const closePalette = useCallback(() => setPaletteOpen(false), [])

  const scrollToId = useCallback((id: string) => {
    const target = document.getElementById(id)
    if (!target) return
    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    target.scrollIntoView({ behavior: reduce ? 'auto' : 'smooth', block: 'start' })
  }, [])

  const scrollToEstimator = useCallback(() => scrollToId('estimator'), [scrollToId])

  const replayLoader = useCallback(() => {
    setLoaderKey((key) => key + 1)
    window.scrollTo({ top: 0, behavior: 'auto' })
  }, [])

  const startFresh = useCallback(() => openBrief(1), [openBrief])
  const openLaneStep = useCallback(() => openBrief(2), [openBrief])
  const openProofSamples = useCallback(() => openProof('research'), [openProof])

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

  // Note: CommandPalette and modals are handled via our dashboard components
  // The template's command palette functionality is replicated via keyboard
  // shortcuts in the main app; here we focus on the landing page flow.

  return (
    <div
      id="top"
      className="landing-root relative min-h-screen overflow-x-clip bg-landing-bg font-sans text-landing-ink antialiased"
    >
      <SessionLanding />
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
        onReplayLoader={replayLoader}
      />

      <LiveChatLauncher />

      <div
        role="status"
        aria-live="polite"
        style={{ marginBottom: 'env(safe-area-inset-bottom)' }}
        className={`pointer-events-none fixed bottom-6 left-1/2 z-[90] max-w-[calc(100vw-2rem)] -translate-x-1/2 rounded-full border border-landing-cyan/30 bg-landing-surface/95 px-4 py-2 font-mono text-xs text-landing-cyan shadow-2xl shadow-black/40 backdrop-blur-md transition duration-200 ${
          toast ? 'translate-y-0 opacity-100' : 'translate-y-2 opacity-0'
        }`}
      >
        {toast}
      </div>

      {proofOpen && (
        <ProofSamples
          key={proofOpen.id}
          initialTab={proofOpen.tab}
          onClose={closeProof}
        />
      )}
    </div>
  )
}