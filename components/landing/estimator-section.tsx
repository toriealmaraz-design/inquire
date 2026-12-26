'use client'

import { useState } from 'react'
import {
  DEADLINES,
  LANES,
  clampVolume,
  estimateGhs,
  isLaneId,
  laneById,
  type DeadlineId,
  type LaneId,
} from './data'
import { CONTAINER, EYEBROW, PRIMARY_BUTTON, SECONDARY_BUTTON, SECTION } from './styles'

type EstimatorSectionProps = {
  service: LaneId
  volume: number
  deadline: DeadlineId
  discount: boolean
  onServiceChange: (lane: LaneId) => void
  onVolumeChange: (volume: number) => void
  onDeadlineChange: (deadline: DeadlineId) => void
  onDiscountChange: (discount: boolean) => void
  onLockIn: () => void
  onCopy: () => void
}

const control =
  'min-h-12 w-full rounded-lg border border-landing-line bg-landing-bg px-3 text-base text-landing-ink transition focus:border-landing-cyan'

export function EstimatorSection({
  service,
  volume,
  deadline,
  discount,
  onServiceChange,
  onVolumeChange,
  onDeadlineChange,
  onDiscountChange,
  onLockIn,
  onCopy,
}: EstimatorSectionProps) {
  const lane = laneById(service)
  const total = estimateGhs({ lane: service, volume, deadline, discount })

  return (
    <section id="estimator" className={`landing-reveal ${SECTION}`} aria-labelledby="estimator-title">
      <div className={CONTAINER}>
        <div className="max-w-xl">
          <p className={EYEBROW}>Live GHS estimator</p>
          <h2 id="estimator-title" className="mt-3 font-display text-3xl font-bold tracking-[-0.02em] text-landing-ink [text-wrap:balance] sm:text-4xl">
            Know the price before you begin
          </h2>
          <p className="mt-3 text-[15px] leading-7 text-landing-muted">
            Instant GHS estimate. No booking call required—a specialist confirms before payment. Paystack (card or Mobile Money) is used after confirmation.
          </p>
        </div>

        <div className="landing-glass landing-frame mt-8 rounded-2xl p-5 shadow-[0_40px_90px_-44px_rgba(2,12,27,0.95)] sm:p-8">
          <div className="grid grid-cols-1 items-end gap-6 lg:grid-cols-12">
            <div className="space-y-5 lg:col-span-7">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label htmlFor="est-service" className="mb-1.5 block text-xs font-medium text-landing-muted">
                    Service
                  </label>
                  <select
                    id="est-service"
                    value={service}
                    onChange={(event) => {
                      if (isLaneId(event.target.value)) onServiceChange(event.target.value)
                    }}
                    className={control}
                  >
                    {LANES.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="est-volume" className="mb-1.5 block text-xs font-medium text-landing-muted">
                    Volume
                  </label>
                  <div className="flex items-center overflow-hidden rounded-lg border border-landing-line bg-landing-bg">
                    <button
                      type="button"
                      onClick={() => onVolumeChange(clampVolume(volume - 1))}
                      aria-label="Decrease volume"
                      className="min-h-12 px-3.5 text-landing-muted transition hover:bg-landing-line/40 hover:text-landing-cyan"
                    >
                      −
                    </button>
                    <input
                      id="est-volume"
                      type="number"
                      inputMode="numeric"
                      min={1}
                      max={200}
                      value={volume}
                      onChange={(event) => onVolumeChange(clampVolume(Number(event.target.value)))}
                      aria-describedby="est-volume-unit"
                      className="w-full min-w-0 bg-transparent py-2 text-center font-mono text-base tabular-nums text-landing-ink focus:outline-none"
                    />
                    <span id="est-volume-unit" className="select-none pr-2 text-xs text-landing-subtle">
                      {lane.unit}
                    </span>
                    <button
                      type="button"
                      onClick={() => onVolumeChange(clampVolume(volume + 1))}
                      aria-label="Increase volume"
                      className="min-h-12 px-3.5 text-landing-muted transition hover:bg-landing-line/40 hover:text-landing-cyan"
                    >
                      +
                    </button>
                  </div>
                </div>
              </div>

              <fieldset className="min-w-0">
                <legend className="mb-2 block text-xs font-medium text-landing-muted">Deadline urgency</legend>
                <div className="flex flex-wrap gap-2">
                  {DEADLINES.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      data-active={deadline === item.id}
                      aria-pressed={deadline === item.id}
                      onClick={() => onDeadlineChange(item.id)}
                      className="landing-urgency min-h-10 rounded-lg border border-landing-line bg-landing-bg px-3.5 py-2 text-sm font-medium text-landing-muted transition hover:border-landing-line-strong"
                    >
                      {item.pillLabel}
                    </button>
                  ))}
                </div>
              </fieldset>

              <DiscountCodeField />
            </div>

            <div className="flex flex-col gap-4 border-t border-landing-line pt-5 lg:col-span-5 lg:border-l lg:border-t-0 lg:pl-6 lg:pt-0">
              <div aria-live="polite" className="rounded-2xl border border-landing-line/60 bg-landing-bg/35 p-4 shadow-[inset_0_1px_0_rgba(232,238,245,0.04)]">
                <p className="font-mono text-[11px] uppercase tracking-[0.18em] text-landing-subtle">Estimated from</p>
                <p className="landing-text-gradient mt-2 inline-block font-mono text-4xl font-bold tracking-tight tabular-nums sm:text-[2.75rem]">
                  GHS {total}
                </p>
                <p className="mt-2 text-xs leading-relaxed text-landing-muted">
                  Paystack (card or Mobile Money) checkout link issued only after quote confirmation.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2.5">
                <button type="button" onClick={onLockIn} className={`${PRIMARY_BUTTON} flex-1 basis-44 whitespace-nowrap`}>
                  Lock in this brief
                </button>
                <button type="button" onClick={onCopy} className={`${SECONDARY_BUTTON} whitespace-nowrap`}>
                  Copy Quote
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  )
}


function DiscountCodeField() {
  const [code, setCode] = useState('')
  const [status, setStatus] = useState<'idle'|'checking'|'valid'|'invalid'>('idle')
  const [percent, setPercent] = useState<number | null>(null)

  async function check() {
    const v = code.trim()
    if (!v) { setStatus('idle'); setPercent(null); return }
    setStatus('checking')
    try {
      const res = await fetch('/api/discount/validate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: v }) })
      const json = await res.json().catch(() => ({}))
      if (res.ok && json?.valid) { setStatus('valid'); setPercent(typeof json.percent === 'number' ? json.percent : null) }
      else { setStatus('invalid'); setPercent(null) }
    } catch {
      setStatus('invalid'); setPercent(null)
    }
  }

  return (
    <div>
      <label htmlFor="est-discount-code" className="mb-1.5 block text-xs font-medium text-landing-muted">
        Discount code <span className="text-landing-subtle">(optional)</span>
      </label>
      <div className="flex gap-2">
        <input
          id="est-discount-code"
          type="text"
          inputMode="text"
          autoComplete="off"
          spellCheck={false}
          placeholder="Enter code"
          value={code}
          onChange={(e) => { setCode(e.target.value); setStatus('idle'); setPercent(null) }}
          className="min-h-12 w-full rounded-lg border border-landing-line bg-landing-bg px-3 text-base text-landing-ink transition focus:border-landing-cyan"
          aria-describedby="est-discount-note"
        />
        <button type="button" onClick={check} disabled={status==='checking' || !code.trim()} className="min-h-12 rounded-lg border border-landing-line bg-landing-surface px-4 text-sm font-medium text-landing-ink transition hover:border-landing-cyan/50 disabled:opacity-50">
          {status==='checking' ? 'Checking...' : 'Apply'}
        </button>
      </div>
      <p id="est-discount-note" className="mt-1.5 text-xs text-landing-subtle">
        {status === 'valid'
          ? `Code valid${percent ? ` (${percent}% off)` : ''}. Discount is confirmed by our team before payment — estimate remains unchanged.`
          : status === 'invalid'
            ? 'Code not recognized. You can still continue without a code.'
            : 'Codes are checked by our team before payment. No self-applied discounts.'}
      </p>
    </div>
  )
}
