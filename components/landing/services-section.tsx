'use client'

import { LANES, type LaneId, type ProofTab } from './data'
import { CONTAINER, EYEBROW, SECTION, SMALL_GHOST } from './styles'

type ServicesSectionProps = {
  onLaneSelect: (lane: LaneId) => void
  onProof: (tab: ProofTab) => void
  onPreset: (lane: LaneId, volume: number, note: string, label: string) => void
}

export function ServicesSection({ onLaneSelect, onProof, onPreset }: ServicesSectionProps) {
  return (
    <section id="services" className={`landing-reveal ${SECTION}`} aria-labelledby="services-title">
      <div className={CONTAINER}>
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-xl">
            <p className={EYEBROW}>Specialist lanes</p>
            <h2 id="services-title" className="mt-3 font-display text-3xl font-bold tracking-[-0.02em] text-landing-ink [text-wrap:balance] sm:text-4xl">
              Choose your lane
            </h2>
            <p className="mt-3 text-[15px] leading-7 text-landing-muted">
              Instant GHS rates, quick-scope presets, and anonymized before/after proof samples.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onProof('research')}
            className="self-start rounded-xl border border-landing-line bg-landing-surface/60 px-4 py-2.5 text-xs font-medium tracking-[0.01em] text-landing-cyan shadow-[inset_0_1px_0_rgba(232,238,245,0.06)] transition duration-200 hover:border-landing-cyan/40 hover:bg-landing-raised hover:text-landing-ink sm:self-auto"
          >
            Before / After Proof
          </button>
        </div>

        <div className="mt-8 space-y-4">
          {LANES.map((lane) => (
            <article key={lane.id} className="landing-glass landing-frame landing-lane rounded-2xl p-5 sm:p-6">
              <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                <div>
                  <h3 className="font-display text-base font-semibold text-landing-ink sm:text-lg">
                    <button
                      type="button"
                      onClick={() => onLaneSelect(lane.id)}
                      aria-label={`Start a ${lane.label} brief`}
                      className="min-h-10 rounded-md text-left transition hover:text-landing-cyan"
                    >
                      {lane.label}
                    </button>
                  </h3>
                  <p className="mt-1 text-sm text-landing-muted">{lane.blurb}</p>
                </div>

                <div className="flex items-center justify-between gap-4 sm:min-w-[260px] sm:justify-end">
                  <div className="sm:text-right">
                    <p className="font-mono text-sm font-semibold tabular-nums text-landing-ink">{lane.priceLabel}</p>
                    <p className="mt-0.5 text-xs text-landing-subtle">{lane.turnaround}</p>
                  </div>
                  <button type="button" onClick={() => onProof(lane.proofTab)} className={SMALL_GHOST}>
                    Proof
                    <span className="sr-only"> for {lane.label}</span>
                  </button>
                </div>
              </div>

              <div className="mt-4 border-t border-landing-line pt-3.5">
                <div className="flex flex-wrap gap-2">
                  {lane.presets.map((preset) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => onPreset(lane.id, preset.volume, preset.note, preset.label)}
                      aria-label={`Load ${preset.label} preset: ${preset.volume} ${lane.unit}. ${preset.note}`}
                      className="inline-flex min-h-9 items-center rounded-full border border-landing-line bg-landing-bg/80 px-3 py-1.5 text-xs text-landing-muted transition hover:border-landing-cyan hover:text-landing-cyan"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap gap-2">
                  {['Sample A', 'Sample B', 'Sample C'].map((label, i) => (
                    <button
                      key={label}
                      type="button"
                      onClick={() => onProof(lane.proofTab)}
                      className="inline-flex min-h-9 items-center rounded-full border border-[rgba(52,184,229,0.28)] bg-[rgba(52,184,229,0.08)] px-3 py-1.5 text-xs text-landing-cyan transition hover:border-landing-cyan hover:bg-[rgba(52,184,229,0.14)]"
                    >
                      Proof chip {i + 1}
                    </button>
                  ))}
                </div>
              </div>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
