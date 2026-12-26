'use client'

import { useMemo, useState } from 'react'
import { ArrowRight, Clock3, Sparkles } from 'lucide-react'
import { AnimatedHeading } from '@/components/visual/animated-heading'
import { deadlineFor, deadlineOptions, quoteFor } from '@/components/intake/pricing'
import { usePricingConfig } from '@/components/intake/use-pricing-config'
import { quickScopePresets } from '@/components/intake/quick-scope'
import { completionWindow } from '@/components/intake/trust-terms'
import { homeServices, type HomeService } from '@/components/home-services'

/** Landing-page teaser for the same quick scopes and GHS estimate used inside intake. */
export function QuickQuote() {
  const [serviceId, setServiceId] = useState<HomeService['id']>(homeServices[0].id)
  const service = homeServices.find((item) => item.id === serviceId) ?? homeServices[0]
  const preset = quickScopePresets.find((item) => item.id === service.presetId) ?? quickScopePresets[0]
  const [volume, setVolume] = useState(preset.volume)
  const [urgency, setUrgency] = useState(preset.urgency)

  const deadline = deadlineFor(urgency)
  const turnaround = completionWindow(urgency)
  const pricingConfig = usePricingConfig()
  const estimate = useMemo(() => quoteFor({ ...preset, volume, urgency, pricingConfig }), [preset, volume, urgency, pricingConfig])

  return (
    <section id="quick-estimate" aria-labelledby="quick-quote-title" className="mx-auto max-w-[1120px] scroll-mt-24 px-5 py-14 lg:px-8 lg:py-20">
      <div className="portal-glass portal-sheen relative overflow-hidden rounded-[2rem] p-5 lg:p-6">
        <div className="pointer-events-none absolute -right-16 top-0 h-48 w-48 rounded-full bg-[var(--c3)]/10 blur-3xl" aria-hidden="true" />
        <div className="grid gap-8 lg:grid-cols-[1fr_1.1fr] lg:gap-12">
          <div>
            <p className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.18em] text-[var(--c4)]"><Sparkles className="size-3.5" /> Know the range before you begin</p>
            <AnimatedHeading as="h2" id="quick-quote-title" style={{ justifyContent: 'flex-start' }} className="mt-3 text-2xl font-bold tracking-tight text-[var(--ice)] sm:text-3xl">Get a quick GHS estimate.</AnimatedHeading>
            <p className="mt-3 max-w-[60ch] text-base leading-[1.65] text-[#C9DFE8]">Shape a rough scope here in seconds. The full intake saves it and a specialist confirms the final quote — there is no charge to ask.</p>
            <div className="mt-6 flex flex-wrap gap-2 text-[11px] font-semibold text-[#C9DFE8]">
              <span className="rounded-full border border-[rgba(120,208,237,0.22)] px-4 py-2">No deposit</span>
              <span className="rounded-full border border-[rgba(120,208,237,0.22)] px-4 py-2">Custom pricing</span>
              <span className="rounded-full border border-[rgba(120,208,237,0.22)] px-4 py-2">Live chat support</span>
            </div>
          </div>

          <div className="rounded-2xl border border-[rgba(120,208,237,0.22)] bg-[#0A3D4E]/75 p-5 lg:p-6">
            <div className="space-y-6">
              <div>
                <label htmlFor="quick-category" className="text-xs font-semibold text-[#C9DFE8]">What do you need?</label>
                <select
                  id="quick-category"
                  value={service.id}
                  onChange={(event) => {
                    const nextService = homeServices.find((item) => item.id === event.target.value)
                    if (!nextService) return
                    const nextPreset = quickScopePresets.find((item) => item.id === nextService.presetId)
                    if (!nextPreset) return
                    setServiceId(nextService.id)
                    setVolume(nextPreset.volume)
                    setUrgency(nextPreset.urgency)
                  }}
                  className="portal-input mt-2 h-11 w-full px-3 text-sm"
                >
                  {homeServices.map((item) => <option key={item.id} value={item.id}>{item.name}</option>)}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between gap-4">
                  <label htmlFor="quick-volume" className="text-xs font-semibold text-[#C9DFE8]">Volume</label>
                  <span className="text-xs font-bold text-[var(--c4)]">{volume} {estimate.unit}</span>
                </div>
                <input id="quick-volume" type="range" min={1} max={20} value={volume} onChange={(event) => setVolume(Number(event.target.value))} aria-label={`Volume in ${estimate.unit}`} className="mt-2 h-11 w-full cursor-pointer accent-[var(--c3)]" />
              </div>

              <fieldset>
                <legend className="flex items-center gap-2 text-xs font-semibold text-[#C9DFE8]"><Clock3 className="size-3.5" /> Deadline and turnaround</legend>
                <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-5">
                  {deadlineOptions.map((item) => (
                    <button key={item.value} type="button" aria-pressed={urgency === item.value} onClick={() => setUrgency(item.value)} className={`min-h-11 rounded-xl border px-2 py-2 text-center transition ${urgency === item.value ? 'border-[var(--c3)]/60 bg-[var(--c3)]/10 text-[var(--ice)]' : 'border-[rgba(120,208,237,0.22)] bg-white/[.03] text-[#C9DFE8] hover:border-[var(--c3)]/40'}`}>
                      <span className="block text-[11px] font-bold leading-4">{item.short}</span>
                      <span className="mt-2 block text-[10px] leading-4">{item.detail}</span>
                    </button>
                  ))}
                </div>
                {deadline.badge && <p className="mt-2 text-[11px] text-[var(--c4)]"><span className="rounded-full border border-[rgba(120,208,237,0.22)] bg-[var(--c3)]/10 px-3 py-1 font-bold">{deadline.badge}</span> · included in the range</p>}
              </fieldset>
            </div>

            <div aria-live="polite" className="mt-8 border-t border-[rgba(120,208,237,0.22)] pt-4">
              <p className="text-[11px] text-[#C9DFE8]">Indicative range · {deadline.short}</p>
              <p className="my-4 text-3xl font-bold tracking-tight text-[var(--ice)]">GHS {estimate.low}–{estimate.high}</p>
              <p className="text-[11px] text-[#C9DFE8]">{service.name} · {volume} {estimate.unit}</p>

              <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
                <div className="text-[11px] text-[#C9DFE8]">
                  <p>Deadline: {deadline.short}</p>
                  <p className="mt-2">Estimated turnaround: {turnaround}</p>
                </div>
                <a href={`/intake?track=${estimate.track}&cat=${preset.cat}`} className="portal-focus inline-flex min-h-11 items-center gap-2 rounded-xl bg-[var(--c3)] px-5 py-3 text-sm font-bold text-[var(--ink)] transition hover:bg-[color-mix(in_srgb,var(--c3)_80%,white)]">
                  Start this brief <ArrowRight className="size-4" />
                </a>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}
