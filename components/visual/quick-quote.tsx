'use client'

import { useMemo, useState } from 'react'
import { deadlineOptions, quoteFor } from '@/components/intake/pricing'
import { quickScopePresets } from '@/components/intake/quick-scope'
import { completionWindow, QA_BUFFER_LABEL } from '@/components/intake/trust-terms'

/** Homepage estimator: open by default, real numbers, one smooth total update. */
export function QuickQuote() {
  const [optionId, setOptionId] = useState(quickScopePresets[0].id)
  const [volume, setVolume] = useState(quickScopePresets[0].volume)
  const [urgency, setUrgency] = useState(quickScopePresets[0].urgency)
  const [touched, setTouched] = useState(false)
  const [submitted, setSubmitted] = useState(false)

  const option = quickScopePresets.find((item) => item.id === optionId) ?? quickScopePresets[0]
  const window = completionWindow(urgency)
  const estimate = useMemo(() => quoteFor({ ...option, volume, urgency }), [option, volume, urgency])

  const unit = estimate.unit
  const volumeError = touched && (!Number.isFinite(volume) || volume < 1)
    ? `Enter a number of ${unit} (at least 1).`
    : touched && volume > 500
      ? `Enter 500 or fewer ${unit} for an online estimate.`
      : ''

  const href = `/intake?preset=${encodeURIComponent(option.id)}&volume=${encodeURIComponent(String(Math.max(1, volume || 1)))}&urgency=${encodeURIComponent(urgency)}`

  return (
    <section id="quick-estimate" aria-labelledby="quick-quote-title" className="border border-[#1B2A40] bg-[#0E1726]" style={{ fontFamily: 'var(--font-ibm-plex-sans), "IBM Plex Sans", ui-sans-serif, system-ui, sans-serif' }}>
      <div className="border-b border-[#1B2A40] px-5 py-4">
        <p className="text-[12px] font-semibold text-[#93A4BC]" style={{ fontFamily: 'var(--font-space-grotesk), "Space Grotesk", ui-sans-serif, sans-serif' }}>Quote estimator</p>
        <h2 id="quick-quote-title" className="mt-2 text-[20px] font-semibold text-[#E6EDF7]" style={{ lineHeight: 1.2, fontFamily: 'var(--font-space-grotesk), "Space Grotesk", ui-sans-serif, sans-serif' }}>
          Estimate your GHS quote
        </h2>
        <p className="mt-2 text-[14px] leading-[1.6] text-[#93A4BC]">
          Pick a service, set the size, and see a starting range. A specialist confirms the final quote before any payment.
        </p>
      </div>

      <div className="space-y-5 px-5 py-5">
        <div>
          <label htmlFor="quick-category" className="block text-[12px] font-semibold text-[#93A4BC]">Service</label>
          <select
            id="quick-category"
            value={optionId}
            onChange={(event) => {
              const next = quickScopePresets.find((item) => item.id === event.target.value)
              if (!next) return
              setOptionId(next.id)
              setVolume(next.volume)
              setUrgency(next.urgency)
              setTouched(false)
              setSubmitted(false)
            }}
            className="mt-2 min-h-[44px] w-full rounded-[6px] border border-[#1B2A40] bg-[#060B14] px-3 py-2 text-[14px] text-[#E6EDF7] outline-none transition-colors focus:border-[#22D3EE] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
          >
            {quickScopePresets.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
          </select>
        </div>

        <div>
          <div className="flex items-end justify-between gap-4">
            <label htmlFor="quick-volume" className="block text-[12px] font-semibold text-[#93A4BC]">Volume ({unit})</label>
            <span className="font-mono text-[12px] text-[#E6EDF7]" style={{ fontFamily: 'var(--font-ibm-plex-mono), "IBM Plex Mono", ui-monospace, monospace' }}>{volume} {unit}</span>
          </div>
          <input
            id="quick-volume"
            name="volume"
            type="number"
            min={1}
            max={500}
            inputMode="numeric"
            value={Number.isFinite(volume) ? volume : ''}
            onChange={(event) => {
              const next = event.target.value === '' ? Number.NaN : Number(event.target.value)
              setVolume(next)
              setSubmitted(false)
            }}
            onBlur={() => setTouched(true)}
            aria-invalid={!!volumeError}
            aria-describedby={volumeError ? 'quick-volume-error' : 'quick-volume-help'}
            className="mt-2 min-h-[44px] w-full rounded-[6px] border border-[#1B2A40] bg-[#060B14] px-3 py-2 text-[14px] text-[#E6EDF7] outline-none transition-colors focus:border-[#22D3EE] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
          />
          {volumeError ? (
            <p id="quick-volume-error" role="alert" className="mt-2 text-[12px] leading-[1.6] text-[#FCA5A5]">{volumeError}</p>
          ) : (
            <p id="quick-volume-help" className="mt-2 text-[12px] leading-[1.6] text-[#93A4BC]">Enter the number of {unit} you need.</p>
          )}
        </div>

        <div>
          <label htmlFor="quick-urgency" className="block text-[12px] font-semibold text-[#93A4BC]">Deadline</label>
          <select
            id="quick-urgency"
            value={urgency}
            onChange={(event) => { setUrgency(event.target.value as typeof urgency); setSubmitted(false) }}
            className="mt-2 min-h-[44px] w-full rounded-[6px] border border-[#1B2A40] bg-[#060B14] px-3 py-2 text-[14px] text-[#E6EDF7] outline-none transition-colors focus:border-[#22D3EE] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
          >
            {deadlineOptions.map((item) => (
              <option key={item.value} value={item.value}>{item.short} ({item.detail})</option>
            ))}
          </select>
        </div>

        <div aria-live="polite" className="border-t border-[#1B2A40] pt-5">
          <p className="text-[12px] text-[#93A4BC]">Estimated range</p>
          <p className="mt-2 font-mono text-[32px] font-semibold tracking-[-0.02em] text-[#E6EDF7]" style={{ fontFamily: 'var(--font-ibm-plex-mono), "IBM Plex Mono", ui-monospace, monospace', lineHeight: 1.1 }}>
            <span className="inline-block transition-[opacity,transform] duration-200 ease-out motion-reduce:transition-none" key={`${estimate.low}-${estimate.high}`}>
              GHS {estimate.low}–{estimate.high}
            </span>
          </p>
          <p className="mt-2 text-[12px] leading-[1.6] text-[#93A4BC]">
            {option.label} · {Number.isFinite(volume) && volume > 0 ? volume : option.volume} {estimate.unit} · {window}
          </p>
          <p className="mt-1 text-[12px] leading-[1.6] text-[#93A4BC]">{QA_BUFFER_LABEL}</p>
        </div>

        {submitted && !volumeError && (
          <p role="status" className="border border-[#1B2A40] bg-[#060B14] px-4 py-3 text-[14px] leading-[1.6] text-[#E6EDF7]">
            Estimate ready. Select <span className="font-semibold">Start a brief with this estimate</span> to continue.
          </p>
        )}

        <div className="flex flex-col gap-3 sm:flex-row">
          <a
            href={href}
            onClick={(event) => {
              setTouched(true)
              if (volumeError || !Number.isFinite(volume) || volume < 1) {
                event.preventDefault()
                setSubmitted(false)
                return
              }
              setSubmitted(true)
            }}
            className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] bg-[#22D3EE] px-5 py-3 text-[14px] font-semibold text-[#060B14] transition-colors hover:bg-[#67E8F9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
          >
            Start a brief with this estimate
          </a>
          <a
            href="/intake"
            className="inline-flex min-h-[44px] items-center justify-center rounded-[6px] border border-[#1B2A40] px-5 py-3 text-[14px] font-semibold text-[#E6EDF7] transition-colors hover:border-[#22D3EE] hover:text-[#22D3EE] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#22D3EE]"
          >
            Start a blank brief
          </a>
        </div>
        <p className="text-[12px] leading-[1.6] text-[#93A4BC]">No deposit before a specialist confirms the quote.</p>
      </div>
    </section>
  )
}
