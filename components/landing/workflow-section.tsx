'use client'

import { CONTAINER, EYEBROW, SECTION } from './styles'

type WorkflowSectionProps = {
  onStartBrief: () => void
  onLaneStep: () => void
  onQuoteStep: () => void
  onOpenProof: () => void
}

export function WorkflowSection({ onStartBrief, onLaneStep, onQuoteStep, onOpenProof }: WorkflowSectionProps) {
  const steps = [
    {
      number: '01',
      hint: 'Brief received →',
      title: 'Brief received',
      description: 'One-question-at-a-time intake with auto-saved drafts and zero personal phone exposure.',
      action: onStartBrief,
      ariaLabel: 'Brief received: open the Start a brief popup',
    },
    {
      number: '02',
      hint: 'Specialist routing →',
      title: 'Specialist routing',
      description: 'Your scope is anonymized and assigned to a verified specialist in your lane.',
      action: onLaneStep,
      ariaLabel: 'Specialist routing: open the brief popup at lane selection',
    },
    {
      number: '03',
      hint: 'Quote confirmation →',
      title: 'Quote confirmation',
      description: 'Confirm your GHS quote first, then pay via Paystack / MoMo only when ready.',
      action: onQuoteStep,
      ariaLabel: 'Quote confirmation: jump to the GHS estimator',
    },
  ]

  return (
    <section id="how-it-works" className={`landing-reveal ${SECTION}`} aria-labelledby="how-it-works-title">
      <div className={CONTAINER}>
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="max-w-xl">
            <p className={EYEBROW}>Workflow</p>
            <h2 id="how-it-works-title" className="mt-3 font-display text-3xl font-bold tracking-[-0.02em] text-landing-ink [text-wrap:balance] sm:text-4xl">
              How it works
            </h2>
          </div>
          <button
            type="button"
            onClick={onOpenProof}
            className="self-start text-sm font-medium text-landing-muted transition duration-200 hover:text-landing-cyan sm:self-auto"
          >
            Inspect anonymized proof samples <span aria-hidden="true" className="text-landing-cyan">→</span>
          </button>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-4 md:grid-cols-3">
          {steps.map((step) => (
            <article key={step.number} className="landing-glass landing-frame landing-lane group relative rounded-2xl p-5 sm:p-6">
              <button
                type="button"
                onClick={step.action}
                aria-label={step.ariaLabel}
                className="absolute inset-0 z-10 rounded-2xl"
              />
              <div className="flex items-center justify-between gap-3">
                <span className="flex size-8 items-center justify-center rounded-lg border border-landing-cyan/30 bg-gradient-to-br from-landing-cyan/20 to-landing-blue/15 font-mono text-xs font-semibold text-landing-cyan">
                  {step.number}
                </span>
                <span className="text-xs font-medium text-landing-subtle transition group-hover:text-landing-cyan">
                  {step.hint}
                </span>
              </div>
              <h3 className="mt-4 font-display text-base font-semibold text-landing-ink transition group-hover:text-landing-cyan">
                {step.title}
              </h3>
              <p className="mt-1.5 text-sm leading-relaxed text-landing-muted">{step.description}</p>
            </article>
          ))}
        </div>
      </div>
    </section>
  )
}
