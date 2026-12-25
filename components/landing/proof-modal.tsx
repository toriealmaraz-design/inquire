'use client'

import { useRef, useState } from 'react'
import { X } from 'lucide-react'
import { ModalShell } from './modal-shell'
import type { ProofTab } from './data'

const TABS: readonly ProofTab[] = ['research', 'slides', 'code']

const PROOF_DATA: Record<ProofTab, { label: string; before: string; after: string }> = {
  research: {
    label: 'APA Citations',
    before: `Mensah (2023) - thesis draft
Missing year/journal formatting
Unverified claim in intro`,
    after: `Mensah, K. (2023). Urban transit equity. Journal of West African Studies, 14(2), 44–61.
Claim tied to cited baseline.`,
  },
  slides: {
    label: 'Slide Deck',
    before: `Slide 4: 140 words of body text
Default theme, no visual hierarchy
Unlabeled bar chart`,
    after: `Slide 4: 3 scannable takeaways
High-contrast dark grid + labeled GHS delta chart`,
  },
  code: {
    label: 'Code Diff',
    before: `- const rate = lanes[type].rate * vol;
+ // Missing null guard on 500 response`,
    after: `+ const lane = LANE_RATES[type] ?? LANE_RATES.default;
+ const total = Math.max(0, Math.round(lane.rate * vol));`,
  },
}

type ProofModalProps = {
  initialTab: ProofTab
  onClose: () => void
}

export function ProofModal({ initialTab, onClose }: ProofModalProps) {
  const [tab, setTab] = useState<ProofTab>(initialTab)
  const tabRefs = useRef<Record<ProofTab, HTMLButtonElement | null>>({
    research: null,
    slides: null,
    code: null,
  })
  const active = PROOF_DATA[tab]

  const handleTabKeys = (event: React.KeyboardEvent<HTMLButtonElement>, index: number) => {
    let next = -1
    if (event.key === 'ArrowRight') next = (index + 1) % TABS.length
    else if (event.key === 'ArrowLeft') next = (index - 1 + TABS.length) % TABS.length
    else if (event.key === 'Home') next = 0
    else if (event.key === 'End') next = TABS.length - 1
    if (next < 0) return
    event.preventDefault()
    const nextTab = TABS[next]
    setTab(nextTab)
    tabRefs.current[nextTab]?.focus()
  }

  return (
    <ModalShell labelledBy="proof-modal-title" onClose={onClose} panelClassName="max-w-xl">
      <div className="flex items-center justify-between gap-3 border-b border-landing-line px-5 py-4">
        <div>
          <p className="font-mono text-xs uppercase tracking-[0.2em] text-landing-cyan">Anonymized Proof</p>
          <h2 id="proof-modal-title" className="font-display text-base font-semibold text-landing-ink">
            Before / After Samples
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close proof samples"
          className="flex size-10 shrink-0 items-center justify-center rounded-md text-landing-muted transition hover:bg-landing-line/40 hover:text-landing-ink"
        >
          <X className="size-5" aria-hidden="true" />
        </button>
      </div>

      <div className="modal-scroll max-h-[80dvh] overflow-y-auto p-5">
        <div role="tablist" aria-label="Proof sample type" className="grid grid-cols-3 gap-2">
          {TABS.map((id, index) => {
            const selected = tab === id
            return (
              <button
                key={id}
                ref={(node) => {
                  tabRefs.current[id] = node
                }}
                type="button"
                role="tab"
                id={`proof-tab-${id}`}
                aria-selected={selected}
                aria-controls="proof-panel"
                tabIndex={selected ? 0 : -1}
                data-autofocus={selected ? '' : undefined}
                onClick={() => setTab(id)}
                onKeyDown={(event) => handleTabKeys(event, index)}
                className={`min-h-11 rounded-lg border py-2 font-mono text-xs transition ${
                  selected
                    ? 'border-landing-cyan bg-landing-cyan/10 text-landing-cyan'
                    : 'border-landing-line bg-landing-bg text-landing-muted hover:border-landing-line-strong hover:text-landing-ink'
                }`}
              >
                {PROOF_DATA[id].label}
              </button>
            )
          })}
        </div>

        <div
          id="proof-panel"
          role="tabpanel"
          aria-labelledby={`proof-tab-${tab}`}
          className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2"
        >
          <div className="rounded-xl border border-landing-danger/25 bg-landing-bg p-4">
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-landing-danger">Before</p>
            <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-landing-muted">
              {active.before}
            </pre>
          </div>
          <div className="rounded-xl border border-landing-cyan/30 bg-landing-bg p-4">
            <p className="font-mono text-xs uppercase tracking-[0.16em] text-landing-cyan">After</p>
            <pre className="mt-2 whitespace-pre-wrap break-words font-mono text-xs leading-relaxed text-landing-ink">
              {active.after}
            </pre>
          </div>
        </div>

        <p className="mt-4 text-xs text-landing-subtle">Samples are anonymized for illustration.</p>
      </div>
    </ModalShell>
  )
}
